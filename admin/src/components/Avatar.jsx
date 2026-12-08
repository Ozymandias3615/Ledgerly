export default function Avatar({ name, square = false, size = "md" }) {
  const initials = (name || "?").split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 2).map((w) => [...w][0].toUpperCase()).join("") || "?";
  return <span className={`avatar avatar-${size}${square ? " avatar-square" : ""}`} aria-hidden="true">{initials}</span>;
}
