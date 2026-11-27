import React, { useContext, useState } from "react";
import "./Compare.css";
import { ShopContext } from "../../Context/ShopContext";
import { API_URL } from "../../api";

// Floating bar (bottom-left) that appears when products are ticked with "Compare",
// and a modal that shows the AI comparison.
const Compare = () => {
  const { compareList, clearCompare, all_product } = useContext(ShopContext);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const runComparison = async () => {
    setOpen(true);
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const resp = await fetch(`${API_URL}/api/ai/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: compareList }),
      });
      const data = await resp.json();
      if (data.success) setResult(data);
      else setError(data.error || "Could not compare these products");
    } catch (e) {
      setError("Could not reach the server");
    }
    setLoading(false);
  };

  const close = () => setOpen(false);

  const imageFor = (id) => (all_product.find((p) => p.id === id) || {}).image;
  const featuresFor = (id) => (result.comparison.find((c) => c.id === id) || {});

  return (
    <>
      {compareList.length > 0 && (
        <div className="compare-bar">
          <span>{compareList.length} selected</span>
          <button
            className="compare-bar-go"
            onClick={runComparison}
            disabled={compareList.length < 2}
            title={compareList.length < 2 ? "Select at least 2 products" : ""}
          >
            Compare with AI
          </button>
          <button className="compare-bar-clear" onClick={clearCompare}>
            Clear
          </button>
        </div>
      )}

      {open && (
        <div className="compare-overlay" onClick={close}>
          <div className="compare-modal" onClick={(e) => e.stopPropagation()}>
            <button className="compare-close" onClick={close} aria-label="Close">
              ×
            </button>
            <h2>AI Product Comparison</h2>

            {loading && <p className="compare-status">Comparing products...</p>}
            {error && <p className="compare-status compare-error">{error}</p>}

            {result && (
              <>
                <div className="compare-scroll">
                  <table className="compare-table">
                    <tbody>
                      <tr>
                        <th></th>
                        {result.products.map((p) => (
                          <td key={p.id}>
                            <img src={imageFor(p.id)} alt="" />
                            <strong>{p.name}</strong>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th>Price</th>
                        {result.products.map((p) => (
                          <td key={p.id}>
                            ${p.price} <span className="compare-old">${p.original_price}</span>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th>Key features</th>
                        {result.products.map((p) => (
                          <td key={p.id}>
                            <ul>{(featuresFor(p.id).key_features || []).map((f, i) => <li key={i}>{f}</li>)}</ul>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th>Pros</th>
                        {result.products.map((p) => (
                          <td key={p.id} className="compare-pros">
                            <ul>{(featuresFor(p.id).pros || []).map((f, i) => <li key={i}>{f}</li>)}</ul>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th>Cons</th>
                        {result.products.map((p) => (
                          <td key={p.id} className="compare-cons">
                            <ul>{(featuresFor(p.id).cons || []).map((f, i) => <li key={i}>{f}</li>)}</ul>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
                {result.recommendation && (
                  <div className="compare-recommendation">
                    <strong>Recommendation: </strong>
                    {result.recommendation}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default Compare;
