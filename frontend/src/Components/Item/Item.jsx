import React, { useContext } from 'react'
import { Link } from 'react-router-dom'
import './Item.css'
import { ShopContext } from '../../Context/ShopContext'

const Item = (props) => {
  const { compareList, toggleCompare } = useContext(ShopContext);

  return (
    <div className="item">
    <Link to={`/product/${props.id}`} ><img onClick={() => window.scrollTo(0,0)} src={props.image} alt="" /></Link>
      <p>{props.name}</p>

      <div className="item-prices">
        <div className="item-price-new">
          ${props.new_price}
        </div>
        <div className="item-price-old">
          ${props.old_price}
        </div>
      </div>

      <label className="item-compare">
        <input
          type="checkbox"
          checked={compareList.includes(props.id)}
          onChange={() => toggleCompare(props.id)}
        />
        Compare
      </label>
    </div>
  )
}

export default Item
