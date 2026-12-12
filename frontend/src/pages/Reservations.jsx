import { useCallback, useEffect, useState } from "react";
import { api } from "../api";

const REFRESH_MS = 5000;

function formatDate(value) {
  return new Date(value).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default function Reservations() {
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [releasing, setReleasing] = useState(false);

  const load = useCallback(async () => {
    const [active, past] = await Promise.all([
      api("/reservations/current"),
      api("/reservations/history"),
    ]);
    setCurrent(active);
    setHistory(past);
  }, []);

  useEffect(() => {
    load().catch((err) => setError(err.message));
    const timer = setInterval(() => load().catch(() => {}), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function release() {
    setError("");
    setReleasing(true);
    try {
      await api(`/reservations/${current.id}/release`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err.message);
      load().catch(() => {});
    } finally {
      setReleasing(false);
    }
  }

  if (!history) return <p className="status">Loading...</p>;

  return (
    <div>
      <h1>My Reservations</h1>

      <div className="card section">
        <h2>Current reservation</h2>
        {current ? (
          <div className="current">
            <div>
              <span className="label">Slot</span>
              <strong>{current.slot.slot_number}</strong>
            </div>
            <div>
              <span className="label">Date</span>
              <strong>
                {formatDate(current.start_time)} to {formatDate(current.end_time)}
              </strong>
            </div>
            <div>
              <span className="label">Status</span>
              <span className={`badge ${current.status}`}>{capitalize(current.status)}</span>
            </div>
            <button disabled={releasing} onClick={release}>
              {releasing ? "Releasing..." : "Release reservation"}
            </button>
          </div>
        ) : (
          <p>You have no active reservation.</p>
        )}
        {error && <p className="error">{error}</p>}
      </div>

      <div className="card section">
        <h2>Previous reservations</h2>
        {history.length === 0 ? (
          <p>No previous reservations yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Slot</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td>{item.slot.slot_number}</td>
                    <td>{formatDate(item.start_time)}</td>
                    <td>{formatDate(item.end_time)}</td>
                    <td>
                      <span className={`badge ${item.status}`}>{capitalize(item.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}