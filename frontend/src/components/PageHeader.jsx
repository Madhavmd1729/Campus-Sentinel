export default function PageHeader({ title, subtitle }) {
  return (
    <div className="page-header">
      <span className="page-eyebrow">Operations center</span>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
  );
}
