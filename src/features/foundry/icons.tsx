const icons = {
  arrow: (
    <>
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20c0-4 3.2-6 7.5-6s7.5 2 7.5 6" />
    </>
  ),
  world: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </>
  ),
  close: (
    <>
      <path d="M5 5 19 19M19 5 5 19" />
    </>
  ),
  filter: (
    <>
      <path d="M4 7h16M7 12h10M10 17h4" />
    </>
  ),
  pin: (
    <>
      <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  spark: (
    <>
      <path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Zm7 13 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </>
  ),
  link: (
    <>
      <path d="M10 14a5 5 0 0 0 7 .3l3-3a5 5 0 1 0-7-7l-1.8 1.8M14 10a5 5 0 0 0-7-.3l-3 3a5 5 0 0 0 7 7l1.8-1.8" />
    </>
  ),
  message: (
    <>
      <path d="M20 11.5a8 8 0 0 1-8 8c-1.5 0-3-.4-4.2-1.2L4 20l1.7-3.8A8 8 0 1 1 20 11.5Z" />
    </>
  ),
  chevron: (
    <>
      <path d="m9 5 7 7-7 7" />
    </>
  ),
  check: (
    <>
      <path d="m4 12 5 5L20 6" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15 9-2.5 5-3.5 1 2.5-5L15 9Z" />
    </>
  ),
  shield: (
    <>
      <path d="m12 2 8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-4Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
};

export function Icon({ name, small = false }: { name: keyof typeof icons; small?: boolean }) {
  return (
    <svg aria-hidden="true" className={small ? "icon sm" : "icon"} viewBox="0 0 24 24">
      {icons[name]}
    </svg>
  );
}
