import { useId } from "react";

/** Original line illustration for the Twiggy dining interface. */
export function GenieBowl({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={className} viewBox="0 0 300 245" fill="none" aria-hidden="true">
      <defs>
        <pattern id={`hatch${id}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <path d="M0 0V7" stroke="#b94e31" strokeWidth="1.5" opacity=".65" />
        </pattern>
      </defs>
      <circle cx="155" cy="118" r="91" stroke="#e8bd76" strokeOpacity=".34" strokeDasharray="3 6" />
      <circle cx="155" cy="118" r="74" fill="#e8bd76" fillOpacity=".10" />
      <g stroke="#f4d49b" strokeWidth="2.5" strokeLinecap="round">
        <path d="M100 75c-14-12 12-17 0-31m25 24c-13-12 12-20 1-35m24 36c-10-11 10-18 2-29" />
        <path d="M56 88v17m-8-8h16M231 54v20m-10-10h20M255 125v12m-6-6h12" />
      </g>
      <g stroke="#f6d59c" strokeWidth="4" strokeLinecap="round">
        <path d="m186 92 54-63m-44 69 57-58" />
      </g>
      <path d="M68 122c6 53 39 83 87 83s81-30 87-83Z" fill="#efad75" stroke="#562f23" strokeWidth="3" />
      <path d="M70 133c12 44 42 69 85 69s73-25 85-69c-41 19-129 19-170 0Z" fill={`url(#hatch${id})`} />
      <path d="M104 194c11 12 28 18 51 18s40-6 51-18" fill="#ed9761" stroke="#562f23" strokeWidth="3" />
      <ellipse cx="155" cy="122" rx="88" ry="25" fill="#f9dfab" stroke="#562f23" strokeWidth="3" />
      <ellipse cx="155" cy="122" rx="75" ry="17" fill="#d97943" stroke="#874226" strokeWidth="2" />
      <g fill="#f8db9e" stroke="#663d2b" strokeWidth="2.4" strokeLinejoin="round">
        <path d="M91 119c2-17 19-29 36-30 13 2 25 13 28 30-18 13-48 13-64 0Z" />
        <path d="M137 117c2-21 20-35 39-36 18 3 31 18 34 37-20 14-52 14-73-1Z" />
        <path d="M185 126c4-13 15-22 28-22 13 1 23 10 27 21-16 9-39 10-55 1Z" />
      </g>
      <g stroke="#a46743" strokeWidth="2" strokeLinecap="round">
        <path d="m105 104 10 8m0-16 8 12m10-15-2 14m11-10-7 13m19-17 9 10m9-17 1 15m12-15-5 15m13-8-6 12m21 0 5 8" />
      </g>
      <g fill="#a9c48a" stroke="#466a45" strokeWidth="1.7">
        <path d="M79 119c-10-12-17-10-21-8 4 10 12 14 21 8Z" />
        <path d="M81 118c-3-14 3-20 9-22 4 9 1 17-9 22Z" />
        <path d="M221 108c1-11 8-16 15-16 1 9-5 15-15 16Z" />
      </g>
      <g fill="#562f23">
        <ellipse cx="135" cy="161" rx="3.5" ry="5" />
        <ellipse cx="174" cy="161" rx="3.5" ry="5" />
      </g>
      <path d="M146 171q9 10 19 0" stroke="#562f23" strokeWidth="3" strokeLinecap="round" />
      <g fill="#e77d56" opacity=".9">
        <ellipse cx="123" cy="171" rx="6" ry="3" />
        <ellipse cx="186" cy="171" rx="6" ry="3" />
      </g>
      <path d="M62 218q88 11 181 0" stroke="#e8bd76" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
