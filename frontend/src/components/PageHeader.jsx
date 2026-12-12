export default function PageHeader({ title, description, children }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="code-type text-2xl font-semibold tracking-tight text-white sm:text-[28px]">{title}</h1>
        {description && <p className="code-comment mt-1.5 max-w-2xl text-[13px] text-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}
