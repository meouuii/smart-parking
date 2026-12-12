import { useCallback, useEffect, useState } from "react";
import { api } from "../api";

const REFRESH_MS = 5000;

const TIMES = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].flatMap((hour) => [
  `${hour}:00`,
  `${hour}:30`,
]);

const DURATIONS = Array.from({ length: 16 }, (_, i) => (i + 1) * 30);

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  const hourText = `${hours} ${hours === 1 ? "hour" : "hours"}`;
  return rest ? `${hourText} ${rest} min` : hourText;
}

function initialStart() {
  const now = new Date();
  const date = new Date(now);
  date.setSeconds(0, 0);
  date.setMinutes(now.getMinutes() < 30 ? 30 : 60);
  const hour = date.getHours();
  return {
    day: date.getDate() === now.getDate() ? "0" : "1",
    time: `${hour % 12 || 12}:${date.getMinutes() === 0 ? "00" : "30"}`,
    period: hour < 12 ? "AM" : "PM",
  };
}

function buildStart({ day, time, period }) {
  const [hourText, minuteText] = time.split(":");
  const date = new Date();
  date.setDate(date.getDate() + Number(day));
  date.setHours(
    (Number(hourText) % 12) + (period === "PM" ? 12 : 0),
    Number(minuteText),
    0,
    0
  );
  return date;
}

export default function Dashboard() {
  const [start, setStart] = useState(initialStart);
  const [minutes, setMinutes] = useState(60);
  const [summary, setSummary] = useState(null);
  const [current, setCurrent] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const from = buildStart(start);
    const to = new Date(from.getTime() + minutes * 60000);
    const params = new URLSearchParams({
      start: from.toISOString(),
      end: to.toISOString(),
    });
    const [slots, active] = await Promise.all([
      api(`/slots?${params}`),
      api("/reservations/current"),
    ]);
    setSummary(slots);
    setCurrent(active);
  }, [start, minutes]);

  useEffect(() => {
    load().catch((err) => setError(err.message));
    const timer = setInterval(() => load().catch(() => {}), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    function clearSelection(event) {
      if (!event.target.closest("[data-keep]")) setSelectedId(null);
    }
    document.addEventListener("mousedown", clearSelection);
    return () => document.removeEventListener("mousedown", clearSelection);
  }, []);

  async function reserve() {
    setError("");
    setSubmitting(true);
    try {
      await api("/reservations", {
        method: "POST",
        body: {
          slot_id: selectedId,
          start_time: buildStart(start).toISOString(),
          minutes,
        },
      });
      setSelectedId(null);
      await load();
    } catch (err) {
      setError(err.message);
      load().catch(() => {});
    } finally {
      setSubmitting(false);
    }
  }

  if (!summary) return <p className="status">Loading...</p>;

  const selected = summary.slots.find((s) => s.id === selectedId && !s.occupied);

  function slotClass(slot) {
    if (current && slot.id === current.slot.id && slot.occupied) return "slot mine";
    if (slot.occupied) return "slot occupied";
    if (selected && slot.id === selected.id) return "slot selected";
    return "slot";
  }

  return (
    <div>
      <h1>Home</h1>

      <div className="card controls">
        <div className="field">
          <span>Start time</span>
          <div className="time-group">
            <select
              aria-label="Day"
              value={start.day}
              onChange={(e) => setStart({ ...start, day: e.target.value })}
            >
              <option value="0">Today</option>
              <option value="1">Tomorrow</option>
            </select>
            <select
              aria-label="Time"
              value={start.time}
              onChange={(e) => setStart({ ...start, time: e.target.value })}
            >
              {TIMES.map((time) => (
                <option key={time} value={time}>
                  {time}
                </option>
              ))}
            </select>
            <select
              aria-label="AM or PM"
              value={start.period}
              onChange={(e) => setStart({ ...start, period: e.target.value })}
            >
              <option value="AM">AM</option>
              <option value="PM">PM</option>
            </select>
          </div>
        </div>
        <label>
          Duration
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {DURATIONS.map((value) => (
              <option key={value} value={value}>
                {formatDuration(value)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="stats">
        <div className="card stat">
          <strong>{summary.total}</strong>
          Total spaces
        </div>
        <div className="card stat">
          <strong>{summary.available}</strong>
          Available
        </div>
        <div className="card stat">
          <strong>{summary.occupied}</strong>
          Occupied
        </div>
      </div>

      <div className="card">
        <div className="lot">
          {summary.slots.map((slot) => (
            <button
              key={slot.id}
              data-keep
              className={slotClass(slot)}
              disabled={slot.occupied}
              onClick={() => setSelectedId(slot.id)}
            >
              {slot.slot_number}
            </button>
          ))}
        </div>

        <div className="legend">
          <span className="free">Available</span>
          <span className="taken">Occupied</span>
          <span className="yours">Your reservation</span>
          <span className="chosen">Selected</span>
        </div>

        <div className="actions">
          {current ? (
            <p>You already have an active reservation for slot {current.slot.slot_number}.</p>
          ) : (
            <>
              <button data-keep disabled={!selected || submitting} onClick={reserve}>
                {selected ? `Reserve ${selected.slot_number}` : "Reserve"}
              </button>
              {!selected && <p>Select an available space.</p>}
            </>
          )}
        </div>
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}