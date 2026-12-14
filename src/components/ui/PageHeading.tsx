interface PageHeadingProps {
  eyebrow: string
  title: string
  description: string
}

export function PageHeading({
  eyebrow,
  title,
  description,
}: PageHeadingProps) {
  return (
    <div className="max-w-3xl">
      <p className="text-[10px] font-bold tracking-[0.2em] text-accent">
        {eyebrow}
      </p>
      <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-[-0.04em] text-white sm:text-[34px]">
        {title}
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
        {description}
      </p>
    </div>
  )
}
