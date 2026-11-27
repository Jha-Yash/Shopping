import React, { useState } from 'react'
import './AddProduct.css'
import upload_area from '../../assets/upload_area.svg'
import { API_URL } from '../../config';

const AddProduct = () => {
  const [image,setImage]=useState(false);
  const [productDetails, setProductDetails] = useState({
        name: "",
        image: "",
        category: "women",
        new_price: "",
        old_price: "",
        description: ""
    });
  const [keywords, setKeywords] = useState("");//only used as hints for the AI, not saved with the product
  const [generating, setGenerating] = useState(false);

  const generateDescription = async () => {
    if (!productDetails.name.trim()) {
      alert("Enter the product title first");
      return;
    }
    setGenerating(true);
    try {
      const resp = await fetch(`${API_URL}/api/ai/generate-description`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: productDetails.name,
          category: productDetails.category,
          keywords: keywords,
        }),
      });
      const data = await resp.json();
      if (data.success) {
        setProductDetails((prev) => ({ ...prev, description: data.description }));
      } else {
        alert(data.error || "Could not generate a description");
      }
    } catch (e) {
      alert("Could not reach the server");
    }
    setGenerating(false);
  };

  const imagehandler=(e)=>{
    setImage(e.target.files[0]);//ab jo image select krenngai vo add ho jayega image state mai
  }
  const changeHandler = (e) => {
    setProductDetails({
        ...productDetails,
        [e.target.name]: e.target.value
    });
}
const Add_Product = async () => {
    console.log(productDetails);
    let responseData;
    let product = productDetails;

    let formData = new FormData();
    formData.append('product', image);

    await fetch(`${API_URL}/upload`, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
        },
        body: formData,
    }).then((resp) => resp.json()).then((data) => {
    responseData = data;
})

if (responseData.success) {
    product.image = responseData.image_url;
    console.log(product);

    await fetch(`${API_URL}/addproduct`, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(product),
    }).then((resp) => resp.json()).then((data) => {
        data.success ? alert("Product Added") : alert("Failed")
    })
}
}
  return (
    <div className="add-product">

      <div className="addproduct-itemfield">
        <p>Product title</p>
        <input
        type="text"
        value={productDetails.name}
        onChange={changeHandler}
        name="name"
        placeholder="Type here"
    />
      </div>

      <div className="addproduct-price">

        <div className="addproduct-itemfield">
          <p>Price</p>
          <input
            type="text"
            value={productDetails.old_price}
            onChange={changeHandler}
            name="old_price"
            placeholder="Type here"
        />
        </div>

        <div className="addproduct-itemfield">
          <p>Offer Price</p>
          <input
            type="text"
            value={productDetails.new_price}
            onChange={changeHandler}
            name="new_price"
            placeholder="Type here"
        />
        </div>

      </div>

      <div className="addproduct-itemfield">
        <p>Product Category</p>
        <select
        value={productDetails.category}
        onChange={changeHandler}
        name="category"
        className="add-product-selector"
    >
          <option value="women">Women</option>
          <option value="men">Men</option>
          <option value="kid">Kid</option>
        </select>
      </div>

      <div className="addproduct-itemfield">
        <p>Keywords for AI (optional)</p>
        <input
          type="text"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          placeholder="e.g. cotton, summer, slim fit"
        />
      </div>

      <div className="addproduct-itemfield">
        <div className="addproduct-desc-header">
          <p>Product description</p>
          <button
            type="button"
            className="addproduct-ai-btn"
            onClick={generateDescription}
            disabled={generating}
          >
            {generating ? "Generating..." : "✨ Generate with AI"}
          </button>
        </div>
        <textarea
          value={productDetails.description}
          onChange={changeHandler}
          name="description"
          rows={4}
          placeholder="Type a description or generate one with AI. You can edit it before saving."
        />
      </div>

      <div className="addproduct-itemfield">
        <label htmlFor="file-input">
          <img src={image?URL.createObjectURL(image):upload_area} className="addproduct-thumbnail-img" /> {/*if image true it will show 
          seleted image else uploadarea image */}
        </label>
        <input onChange={imagehandler} type="file" name="image" id="file-input" hidden />
      </div>

      <button
            onClick={() => { Add_Product() }}
            className="addproduct-btn"
        >
            ADD
        </button>

    </div>
  )
}

export default AddProduct
