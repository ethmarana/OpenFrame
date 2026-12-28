const display = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function Choose({ label, value, onChange, items, names = {} }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {items.map((v) => (
          <option key={v} value={v}>
            {names[v] ?? display(v)}
          </option>
        ))}
      </select>
    </label>
  );
}
