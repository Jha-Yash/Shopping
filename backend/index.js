require("dotenv").config(); // loads backend/.env (MONGO_URI, GEMINI_API_KEY, ...)
//initializing dependecies and modules
const port=process.env.PORT || 4000;
const JWT_SECRET=process.env.JWT_SECRET || 'secret_ecom';
const express=require("express");//for creating API
const app =express();//created app instance using express
const mongoose=require("mongoose");// for databases ,Connects Node.js to MongoDB and defines schemas
const jwt =require("jsonwebtoken");// for userauth system , Used for login tokens
const multer=require("multer");//for storing images
const path=require("path");//using this path we can get access to backend directory in our express app
const cors=require("cors");//using this we can add permision to our appli. to access the backend ,Allows frontend (React) to talk to backend
//Without it → browser blocks API calls
const { error } = require("console");
const { type } = require("os");
app.set('trust proxy', true);//so req.protocol / req.ip are correct behind Vercel
app.use(cors());
app.use(express.json());
//database connection with mongodb
// The connection string now lives in backend/.env (MONGO_URI) instead of the source code
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.log(err));

//API Creation

// Public URL of this server (BASE_URL env var, or worked out from the request)
const baseUrl=(req)=>process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
// Products saved during local development have http://localhost:4000 image URLs; point them at this server
const fixImageUrl=(req,url)=>typeof url==='string'?url.replace(/^https?:\/\/localhost:\d+/,baseUrl(req)):url;
app.locals.fixImageUrl=fixImageUrl;
const fixImages=(req,products)=>products.map(p=>{const o=p.toObject();o.image=fixImageUrl(req,o.image);return o;});

app.get("/",(req,res)=>{
    res.send("Express is Running")
})

//Image Storage Engine - You are allowing your server to receive an image, save it on disk, and give back a URL to access it.

const Storage=multer.diskStorage({ //multer.diskStorage(...) — “Where & how to save image You are telling multer:“When someone uploads a file:Save it inside upload/images Give it a unique name”
    destination:path.join(__dirname,'upload/images'),
    filename:(req,file,cb)=>{//You are generating a unique filename so files don’t overwrite each other.
        return cb(null,`${file.fieldname}_${Date.now()}${path.extname(file.originalname)}`)//file.fieldname → name used in Postman / frontend (product)Date.now() → current timestamppath.extname(...) → keeps .png, .jpg, etc.
    }
})

// On Vercel the disk is read-only, so when a Vercel Blob token is set, images go to Vercel Blob instead
const useBlob=!!process.env.BLOB_READ_WRITE_TOKEN;
const upload=multer({storage:useBlob?multer.memoryStorage():Storage}) //“Create an upload handler using the rules we just defined.”This upload is now a middleware.

//Creating Uplaod Endpoint for images
app.use("/images",express.static(path.join(__dirname,'upload/images')))//express.static — “Make images publicly accessible” ,“If someone opens /images/filename.png,serve the file from upload/images.” 
// So this URL works in browser: http://localhost:4000/images/product_1705734523456.png
//Without this line → image exists on disk but browser can’t access it.
app.post("/upload",upload.single('product'),async (req,res)=>{//API to upload image //keyname product type: multipart/form-data
  try{
    if(useBlob){
      const { put }=require("@vercel/blob");
      const name=`images/${req.file.fieldname}_${Date.now()}${path.extname(req.file.originalname)}`;
      const blob=await put(name,req.file.buffer,{access:'public',contentType:req.file.mimetype});
      return res.json({success:1,image_url:blob.url});
    }
    res.json({
      success:1,
      image_url:`${baseUrl(req)}/images/${req.file.filename}`
    })
  }catch(err){
    console.log(err);
    res.status(500).json({success:0,errors:"Image upload failed"});
  }
})
// 🧠 What happens when you hit /upload?
// Step-by-step flow:// Client (Postman / React) sends a file// key name: product// type: multipart/form-data// upload.single('product')
// extracts the file// saves it to disk// puts file info in req.file// File is saved upload/images/product_1705734523456.png
//What is upload.single('product') exactly? “Expect one file(Handle single image), and its key name must be product” Server responds with image URL
//{ "success": 1,"image_url": "http://localhost:4000/images/product_1705734523456.png"}


//  Schema for Creating Products

const Product=mongoose.model("Product",{
    id:{
        type:Number,
        required:true
    },
    name:{
        type:String,
        required:true
    },
    image:{
        type:String,//idhr jo upload sai url mila vo daalengai
        required:true
    },
    category:{
        type:String,
        required:true
 },
 old_price:{
        type:Number,
        required:true
 },
 new_price:{
        type:Number,
        required:true
 },
 description:{
        type:String,
        default:""
 },
 date:{
       type:Date,
       default:Date.now
 },
 available:{
    type:Boolean,
    default:true
 }

})
// AI endpoints (Gemini): /api/ai/generate-description, /api/ai/compare, /api/ai/assistant
require("./ai")(app, Product);

//1️⃣ Why do we need Upload API if we already have Add Product API?Because image ≠ product data.Think like this (real-world analogy):
// Upload API → “Upload photo to server & give me its URL”
// Add Product API → “Save product details in mongo database using that image URL”// They do two different jobs.

app.post('/addproduct', async (req, res) => {
    let products =await Product.find({});//saare products array(products) mai store krliye
    let id;//isse ab hume separatley id enter krne ki need ni hai ye khud assign krdega id
    if(products.length>0){
        let lastarrayproduct = products.slice(-1);
        let lastproduct = lastarrayproduct[0];
        id = lastproduct.id + 1;

    }else{
        id=1;
    }

  const product = new Product({ //Product → Class ,product → Object made from that class
    id: id,
    name: req.body.name,
    image: req.body.image,
    category: req.body.category,
    new_price: req.body.new_price,
    old_price: req.body.old_price,
    description: req.body.description || "",
  });
console.log(product)
  await product.save();//save hone mai time lg skta isliye await use
console.log("saved");
  res.json({
    success: true,
    name: req.body.name,
  });
});

app.post('/removeproduct', async (req, res) => {
  await Product.findOneAndDelete({id:req.body.id});//save hone mai time lg skta isliye await use
console.log("Removed");
  res.json({
    success: true,
    name: req.body.name,
  });
});

//Creating API for getting all products

app.get('/allproducts', async (req, res) => {
 let products =await Product.find({});
console.log("all products fetched");
  res.send(fixImages(req,products));
});


//schema creating for User model
const Users = mongoose.model('Users', {
    name:{
        type:String,
    },
    email:{
        type:String,
        unique:true,
    },
    password:{
        type:String,
    },
    cartData:{
        type:Object,
    },
    date:{
      type:Date,
      default:Date.now,
    }
});

// creating endpoint for registering the user 
app.post('/signup',async (req,res)=>{
  let check =await Users.findOne({email:req.body.email});
  if(check){
    return res.status(400).json({success:false,errors:"existing user found with same email address"})
  }
  let cart={};
  for(let i=0;i<300;i++){
     cart[i]=0;

  }
  const user=new Users({
    name:req.body.username,
    email:req.body.email,
    password:req.body.password,
    cartData:cart,
  })
  await user.save();
  
  const data={
    user:{
      id:user.id
    }
  }
  const token= jwt.sign(data,JWT_SECRET);
  res.json({success:true,token})

})


// creating endpoint for user login
app.post('/login',async (req,res)=>{
  let user =await Users.findOne({email:req.body.email});
  if(user){
    const passcompare=req.body.password==user.password;
    if(passcompare){
       const data={
    user:{
      id:user.id
    }
  }
  const token= jwt.sign(data,JWT_SECRET);
  res.json({success:true,token})
    }else{
      res.json({success:false,errors:"Wrong Password"})
    }
   
  }else{
       res.json({success:false,errors:"Wrong EmailId"})
  }
 
  })

  // creating endpoint for newcollection data
app.get('/newcollections', async (req, res) => {
    let products = await Product.find({});//stored all the products
    let newcollection = products.slice(1).slice(-8);//added 8 newly added product to new collection

    console.log("NewCollection Fetched");
    res.send(fixImages(req,newcollection));
});

 // creating endpoint for poppular in women section
app.get('/popularinwomen', async (req, res) => {
    let products = await Product.find({ category: "women" });
    let popular_in_women = products.slice(0, 4);

    console.log("Popular in women fetched");
    res.send(fixImages(req,popular_in_women));
});

// creating middleware to fetch user
const fetchUser = async (req, res, next) => {

    const token = req.header('auth-token');

    if (!token) {
        res.status(401).send({
            errors: "Please authenticate using valid token"
        });
    }
    else {
        try {
            const data = jwt.verify(token, JWT_SECRET);

            req.user = data.user;

            next();

        } catch (error) {
            res.status(401).send({
                errors: "please authenticate using valid token"
            });
        }
    }
};//Without fetchUser You wouldn't know which user's cart to update

// creating endpoint for adding products in cartdata
app.post('/addtocart', fetchUser, async (req, res) => {
  console.log("Added", req.body.itemId);

    let userData = await Users.findOne({
        _id: req.user.id
    });

    userData.cartData[req.body.itemId] += 1;

    await Users.findOneAndUpdate(
        { _id: req.user.id },
        { cartData: userData.cartData }
    );

    res.send("Added");
});

// creating endpoint to remove product from cartdata
app.post('/removefromcart', fetchUser, async (req, res) => {

    console.log("removed", req.body.itemId);

    // Find the logged-in user
    let userData = await Users.findOne({
        _id: req.user.id
    });

    // Remove only if quantity is greater than 0
    if (userData.cartData[req.body.itemId] > 0) {
        userData.cartData[req.body.itemId] -= 1;
    }

    // Update the user's cart in MongoDB
    await Users.findOneAndUpdate(
        { _id: req.user.id },
        { cartData: userData.cartData }
    );

    res.send("Removed");
});

// creating endpoint to get cartdata
app.post('/getcart', fetchUser, async (req, res) => {

    console.log("GetCart");

    let userData = await Users.findOne({
        _id: req.user.id
    });

    res.json(userData.cartData);
});

// Run a normal server locally; on Vercel the app is exported and run as a serverless function
if(require.main===module){
app.listen(port,(error)=>{
    if(!error){
        console.log("server running on port"+port)
    }else{
        console.log("Error : "+error)
    }
})
}

module.exports=app;
