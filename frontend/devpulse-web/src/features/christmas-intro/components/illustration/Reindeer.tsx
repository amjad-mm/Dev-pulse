export interface ReindeerProps {
  /** The lead reindeer carries the softly glowing red nose. */
  lead?: boolean;
}

const ANTLER_BEAM = 'M 78 -61 C 74 -72 67 -80 56 -86 C 47 -91 41 -98 38 -108';
const ANTLER_BROW = 'M 75 -67 C 82 -74 87 -83 88 -94';
const ANTLER_BEZ = 'M 67 -81 C 73 -89 77 -98 78 -106';
const ANTLER_TREZ = 'M 58 -86 C 58 -95 55 -102 50 -109';
const ANTLER_BACK = 'M 51 -88 C 43 -91 36 -91 29 -88';

/**
 * One reindeer drawn in local coordinates (roughly -75..112 x -108..75).
 * The same component is reused for both members of the team; the far one is
 * toned down by CSS for atmospheric depth. Legs carry individual swing classes
 * so the gallop cycle stays in sync with the sleigh's flight cadence.
 */
export function Reindeer({ lead = false }: ReindeerProps) {
  return (
    <g>
      {/* Far ear tucked behind the antlers */}
      <path
        d="M 80 -63 C 80 -72 72 -78 65 -75 C 66 -68 72 -62 80 -63 Z"
        fill="#70401f"
      />

      {/* Far antler */}
      <g
        fill="none"
        stroke="url(#ci-antler-dark)"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(6.5 -1.5) rotate(2.5 78 -60)"
        opacity="0.94"
      >
        <path d={ANTLER_BEAM} strokeWidth="4.2" />
        <path d={ANTLER_BROW} strokeWidth="3.5" />
        <path d={ANTLER_BEZ} strokeWidth="3.4" />
        <path d={ANTLER_TREZ} strokeWidth="3.2" />
        <path d={ANTLER_BACK} strokeWidth="3.2" />
      </g>

      {/* Near antler: darker base, sunlit ivory tips */}
      <g
        fill="none"
        stroke="url(#ci-antler)"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={ANTLER_BEAM} strokeWidth="4.7" />
        <path d={ANTLER_BROW} strokeWidth="3.8" />
        <path d={ANTLER_BEZ} strokeWidth="3.7" />
        <path d={ANTLER_TREZ} strokeWidth="3.4" />
        <path d={ANTLER_BACK} strokeWidth="3.4" />
      </g>
      <g
        fill="none"
        stroke="#fff5df"
        strokeLinecap="round"
        strokeOpacity="0.55"
        transform="translate(-0.5 -0.6)"
      >
        <path d="M 73 -77 C 65 -83 53 -88 44 -99" strokeWidth="1.2" />
        <path d="M 77 -77 C 81 -83 84 -88 86 -93" strokeWidth="1" />
        <path d="M 70 -86 C 73 -92 75 -97 77 -102" strokeWidth="0.9" />
      </g>

      {/* Tail */}
      <path
        d="M -55 -14 C -64 -22 -73 -18 -70 -10 C -68 -4 -61 0 -54 -1 Z"
        fill="url(#ci-deer-body)"
      />
      <path
        d="M -59 -15 C -65 -19 -70 -16 -68 -11 C -66 -7 -62 -5 -58 -5 C -61 -8 -61 -12 -59 -15 Z"
        fill="url(#ci-deer-cream)"
        opacity="0.85"
      />

      {/* Far hind leg, trailing behind in an airborne stride */}
      <g className="ci-reindeer-leg ci-reindeer-leg--hind-far ci-leg-swing-a">
        <path
          d="M -47.3 -10.8 L -48.8 -9.6 L -50.9 -8.0 L -53.5 -6.2 L -56.1 -4.3 L -58.5 -2.5 L -60.6 -0.7 L -62.8 1.2 L -65.1 3.1 L -67.5 5.2 L -69.7 7.3 L -71.7 9.3 L -73.4 11.3 L -74.7 13.2 L -75.9 14.9 L -77.0 16.5 L -78.4 18.1 L -79.8 19.7 L -81.2 21.4 L -82.6 23.0 L -83.9 24.6 L -85.5 26.1 L -87.1 27.6 L -88.7 29.2 L -90.3 30.8 L -91.7 32.3 L -93.1 33.6 L -94.3 34.9 L -95.4 36.1 L -96.5 37.3 L -97.5 38.5 L -98.3 39.9 L -99.2 41.5 L -99.9 43.0 L -100.6 44.2 L -100.9 45.1 L -95.1 48.9 L -94.4 48.2 L -93.5 47.1 L -92.5 45.9 L -91.5 44.7 L -90.5 43.5 L -89.8 42.4 L -89.0 41.2 L -88.2 40.0 L -87.3 38.9 L -86.3 37.7 L -84.9 36.6 L -83.3 35.4 L -81.6 34.1 L -79.8 32.7 L -78.1 31.4 L -76.2 30.2 L -74.4 29.0 L -72.6 27.9 L -70.8 26.7 L -69.0 25.5 L -67.1 24.3 L -65.3 23.2 L -63.6 22.3 L -62.0 21.5 L -60.3 20.7 L -58.2 20.0 L -55.8 19.3 L -53.2 18.4 L -50.4 17.5 L -47.5 16.5 L -44.7 15.2 L -41.8 13.9 L -38.9 12.6 L -36.5 11.5 L -34.7 10.8 Z"
          fill="url(#ci-deer-leg-dark)"
        />
        <path
          d="M -100.5 48.8 C -96.2 46.4 -90.4 47.8 -88.2 51.4 C -86.2 55 -87.9 58.6 -91.8 59.3 L -103.4 58.4 C -105.2 55 -104 51.5 -100.5 48.8 Z"
          fill="url(#ci-hoof)"
        />
      </g>

      {/* Far front leg, reaching forward beneath the chest */}
      <g className="ci-reindeer-leg ci-reindeer-leg--front-far ci-leg-swing-b">
        <path
          d="M 14.5 7.0 L 15.9 8.2 L 17.9 10.1 L 20.2 12.4 L 22.7 14.9 L 25.2 17.2 L 27.7 19.5 L 30.3 21.7 L 32.9 23.8 L 35.3 25.8 L 37.3 27.5 L 39.1 29.2 L 40.6 30.6 L 41.9 31.8 L 42.9 32.9 L 43.9 34.2 L 45.1 35.6 L 46.3 37.4 L 47.5 39.5 L 48.8 41.7 L 50.1 43.9 L 51.3 46.0 L 52.5 48.0 L 53.7 49.8 L 54.7 51.4 L 55.5 52.8 L 55.9 53.8 L 56.1 54.7 L 56.3 55.5 L 56.5 56.6 L 56.9 57.8 L 57.7 59.1 L 58.5 60.5 L 59.4 61.8 L 60.1 62.9 L 60.7 63.7 L 67.3 60.3 L 67.0 59.4 L 66.5 58.2 L 66.0 56.7 L 65.5 55.3 L 65.1 54.2 L 64.7 53.4 L 64.3 52.7 L 63.9 51.8 L 63.3 50.6 L 62.5 49.2 L 61.7 47.6 L 60.7 45.8 L 59.7 43.9 L 58.8 42.0 L 57.9 40.1 L 57.3 38.0 L 56.7 35.7 L 56.0 33.2 L 55.2 30.5 L 54.1 27.8 L 52.7 25.6 L 51.2 23.6 L 49.7 21.9 L 48.3 20.3 L 46.7 18.5 L 44.8 16.2 L 42.7 13.8 L 40.5 11.3 L 38.5 9.0 L 36.8 6.8 L 35.2 4.3 L 33.4 1.7 L 31.8 -0.9 L 30.4 -3.2 L 29.5 -5.0 Z"
          fill="url(#ci-deer-leg-dark)"
        />
        <path
          d="M 57.8 64.4 C 61.8 62.2 67.6 63.4 70.2 66.8 C 72.2 69.8 70.8 73.4 67 74.2 L 56 73.8 C 54 71 54.6 67 57.8 64.4 Z"
          fill="url(#ci-hoof)"
        />
      </g>

      {/* Torso with cream underside, dapples and rim light */}
      <g clipPath="url(#ci-reindeer-body-clip)">
        <path
          d="M 46 -3 C 48 -13 40 -22 26 -27 C 6 -33 -24 -31 -43 -20 C -56 -12 -63 -1 -59 9 C -56 18 -43 24 -25 25 C -5 26 18 24 34 18 C 43 14 47 6 46 -3 Z"
          fill="url(#ci-deer-body)"
        />
        {/* Deep underside shadow */}
        <path
          d="M -59 8 C -48 22 -22 27 2 26 C 24 25 40 18 47 4 C 38 22 18 31 -10 31 C -34 31 -51 22 -59 8 Z"
          fill="#3f1f0f"
          opacity="0.42"
        />
        {/* Soft cream chest and belly */}
        <path
          d="M 45 2 C 39 12 27 18 8 20 C -11 22 -32 20 -48 12 C -33 24 -8 27 15 23 C 31 20 41 13 45 2 Z"
          fill="url(#ci-deer-cream)"
          opacity="0.86"
        />
        {/* Dappled flank */}
        <g fill="#f6cfa8" opacity="0.16">
          <ellipse cx="-34" cy="-8" rx="5.2" ry="3.8" />
          <ellipse cx="-17" cy="-14" rx="6" ry="4.2" />
          <ellipse cx="2" cy="-10" rx="4.6" ry="3.4" />
          <ellipse cx="-25" cy="3" rx="4.2" ry="3" />
          <ellipse cx="14" cy="-17" rx="4" ry="2.8" />
          <ellipse cx="27" cy="-8" rx="3.6" ry="2.8" />
          <ellipse cx="-7" cy="2" rx="3.4" ry="2.5" />
        </g>
        {/* Warm key light along the back */}
        <path
          d="M -50 -15 C -32 -27 -6 -30 22 -25 C 34 -23 42 -18 46 -11"
          fill="none"
          stroke="#ffd7ae"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.34"
        />
        <path
          d="M -57 -3 C -56 4 -53 9 -49 12"
          fill="none"
          stroke="#ffd2a2"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.22"
        />
      </g>

      {/* Near hind leg, strong haunch tapering into a swept-back hock */}
      <g className="ci-reindeer-leg ci-reindeer-leg--hind-near ci-leg-swing-b">
        <path
          d="M -42.5 -9.5 L -43.7 -8.2 L -45.5 -6.5 L -47.5 -4.6 L -49.6 -2.6 L -51.5 -0.9 L -53.1 1.1 L -54.9 3.2 L -56.9 5.3 L -58.8 7.6 L -60.7 9.7 L -62.3 11.7 L -63.8 13.6 L -65.1 15.5 L -66.4 17.4 L -67.7 19.4 L -69.1 21.3 L -70.3 23.3 L -71.5 25.2 L -72.5 26.9 L -73.6 28.7 L -74.9 30.3 L -76.5 32.0 L -78.1 33.8 L -79.6 35.5 L -81.0 37.2 L -82.4 38.6 L -83.6 39.8 L -84.6 40.9 L -85.6 42.0 L -86.6 43.0 L -87.5 44.4 L -88.5 45.9 L -89.5 47.4 L -90.3 48.7 L -90.8 49.6 L -85.2 54.4 L -84.3 53.7 L -83.2 52.7 L -81.9 51.4 L -80.6 50.2 L -79.4 49.0 L -78.5 47.7 L -77.7 46.5 L -76.9 45.3 L -76.0 44.1 L -75.0 42.8 L -73.6 41.5 L -71.9 40.1 L -70.1 38.6 L -68.2 37.0 L -66.4 35.3 L -64.6 33.8 L -62.9 32.3 L -61.3 31.0 L -59.8 29.7 L -58.3 28.6 L -56.6 27.7 L -54.9 26.9 L -53.2 26.0 L -51.3 25.2 L -49.3 24.3 L -47.1 23.4 L -44.7 22.4 L -42.0 21.3 L -39.3 20.1 L -36.5 18.9 L -34.0 17.2 L -31.4 15.4 L -29.0 13.8 L -27.0 12.4 L -25.5 11.5 Z"
          fill="url(#ci-deer-leg)"
        />
        <path
          d="M -29 7 C -37 13 -47 19 -57 23"
          fill="none"
          stroke="#f4bf8e"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.28"
        />
        <path
          d="M -68 26 C -66 30 -65 34 -66 38"
          fill="none"
          stroke="#4a2411"
          strokeWidth="1.45"
          strokeLinecap="round"
          opacity="0.5"
        />
        <path
          d="M -92.6 52.6 C -88.3 50.2 -82.6 51.6 -80.4 55.2 C -78.4 58.8 -80.1 62.4 -84 63.1 L -95.6 62.2 C -97.4 58.8 -96.2 55.3 -92.6 52.6 Z"
          fill="url(#ci-hoof)"
        />
        <path
          d="M -89.4 55.4 C -86.2 54.2 -82.8 55 -81.2 57.2"
          fill="none"
          stroke="#a89586"
          strokeWidth="1.15"
          strokeLinecap="round"
          opacity="0.5"
        />
      </g>

      {/* Near front leg, extended gracefully towards the lead */}
      <g className="ci-reindeer-leg ci-reindeer-leg--front-near ci-leg-swing-a">
        <path
          d="M 22.1 7.0 L 23.6 8.0 L 25.6 9.7 L 27.9 11.7 L 30.3 13.8 L 32.8 15.9 L 35.2 18.0 L 37.7 20.2 L 40.2 22.4 L 42.6 24.4 L 44.8 26.3 L 46.9 28.0 L 48.7 29.5 L 50.3 30.7 L 51.6 31.8 L 52.9 33.0 L 54.2 34.3 L 55.6 35.9 L 56.9 37.7 L 58.3 39.6 L 59.7 41.4 L 60.9 43.3 L 62.1 45.1 L 63.2 46.9 L 64.3 48.6 L 65.3 50.1 L 65.9 51.5 L 66.5 52.6 L 66.9 53.6 L 67.3 54.4 L 67.7 55.3 L 68.5 56.4 L 69.4 57.6 L 70.2 58.8 L 71.0 59.9 L 71.6 60.7 L 78.4 57.3 L 78.2 56.4 L 77.8 55.1 L 77.3 53.6 L 76.8 52.1 L 76.3 50.7 L 75.6 49.6 L 74.9 48.7 L 74.2 47.8 L 73.5 47.0 L 72.7 45.9 L 72.0 44.3 L 71.2 42.6 L 70.3 40.6 L 69.3 38.6 L 68.3 36.6 L 67.5 34.5 L 66.6 32.3 L 65.6 29.9 L 64.5 27.5 L 63.1 25.0 L 61.5 22.8 L 59.9 20.9 L 58.3 19.2 L 56.8 17.5 L 55.2 15.7 L 53.3 13.5 L 51.3 11.2 L 49.1 8.7 L 47.1 6.3 L 45.2 4.1 L 43.5 1.7 L 41.8 -0.8 L 40.1 -3.2 L 38.8 -5.4 L 37.9 -7.0 Z"
          fill="url(#ci-deer-leg)"
        />
        <path
          d="M 36 3 C 44 13 53 22 60 31"
          fill="none"
          stroke="#f6c190"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.34"
        />
        <path
          d="M 56 32 C 60 33.4 64 33 68 31"
          fill="none"
          stroke="#4c2512"
          strokeWidth="1.45"
          strokeLinecap="round"
          opacity="0.48"
        />
        <path
          d="M 68.2 61.4 C 72.2 59 78 60.2 80.6 63.6 C 82.6 66.6 81.2 70.2 77.4 71 L 66.4 70.6 C 64.4 67.8 65 63.8 68.2 61.4 Z"
          fill="url(#ci-hoof)"
        />
        <path
          d="M 71 64.2 C 74 62.8 77 63.4 79 65.4"
          fill="none"
          stroke="#a89586"
          strokeWidth="1.15"
          strokeLinecap="round"
          opacity="0.5"
        />
      </g>

      {/* Saddle blanket and girth */}
      <g>
        <path
          d="M -27 -29 C -14 -34 6 -34 23 -27 L 20 -7 C 6 -13 -10 -14 -24 -9 Z"
          fill="url(#ci-saddle-green)"
          stroke="url(#ci-gold-rich)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M -22 -26 C -10 -30 5 -30 19 -25 L 17 -13 C 5 -17 -8 -17 -19 -14 Z"
          fill="none"
          stroke="#f4d58e"
          strokeWidth="0.9"
          strokeDasharray="2.4 2.4"
          opacity="0.72"
        />
        <circle cx="0" cy="-21" r="4" fill="#0a3a2b" stroke="#f2cc78" strokeWidth="0.9" />
        <path
          d="M 0 -24.2 L 1 -22 L 3.2 -21 L 1 -20 L 0 -17.8 L -1 -20 L -3.2 -21 L -1 -22 Z"
          fill="#ffe6a6"
        />
        {/* Girth strap wrapping the barrel */}
        <path
          d="M 14 -28 C 20 -14 20 3 13 20 C 10 23 7 25 4 25"
          fill="none"
          stroke="url(#ci-leather)"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        <path
          d="M 14 -28 C 20 -14 20 3 13 20 C 10 23 7 25 4 25"
          fill="none"
          stroke="#edc36a"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeDasharray="3.5 3"
          opacity="0.8"
        />
        <circle cx="18.2" cy="-4" r="2.6" fill="url(#ci-gold-rich)" stroke="#6f470f" strokeWidth="0.8" />
        <circle cx="18.2" cy="-4" r="0.9" fill="#59380b" />
        {/* Short trace running forward to the collar */}
        <path
          d="M 21 -24 C 28 -22 33 -21 38 -22"
          fill="none"
          stroke="url(#ci-leather)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </g>

      {/* Mane along the crest of the neck */}
      <path
        d="M 20 -17 C 16 -28 22 -39 33 -46 C 36 -50 36 -54 35 -58 C 40 -55 43 -57 45 -62 C 48 -57 52 -58 55 -63 C 57 -58 62 -58 66 -62 L 64 -51 C 56 -55 48 -48 40 -39 C 32 -31 27 -23 25 -14 Z"
        fill="url(#ci-mane)"
      />
      <g fill="none" stroke="#b97a4e" strokeWidth="1.4" strokeLinecap="round" opacity="0.55">
        <path d="M 25 -22 C 27 -31 34 -38 42 -43" />
        <path d="M 33 -29 C 38 -35 44 -40 50 -44" />
        <path d="M 46 -49 C 48 -53 49 -56 49 -59" />
      </g>

      {/* Neck */}
      <g clipPath="url(#ci-reindeer-neck-clip)">
        <path
          d="M 20 -24 C 32 -29 44 -38 53 -52 C 57 -58 62 -62 68 -63 L 77 -42 C 70 -33 68 -20 61 -8 C 54 4 46 12 35 13 C 25 4 20 -10 20 -24 Z"
          fill="url(#ci-deer-neck)"
        />
        {/* Cream throat and chest bib */}
        <path
          d="M 77 -43 C 71 -33 68 -20 61 -8 C 55 3 47 10 37 13 C 45 1 52 -13 58 -28 C 63 -39 69 -43 77 -43 Z"
          fill="url(#ci-deer-cream)"
          opacity="0.9"
        />
        {/* Shadow under the jaw */}
        <path
          d="M 68 -61 C 65 -50 63 -38 57 -25 C 63 -35 69 -46 73 -57 Z"
          fill="#3f1f0e"
          opacity="0.32"
        />
        {/* Lit crest */}
        <path
          d="M 27 -27 C 36 -32 45 -40 53 -51 C 57 -57 61 -60 66 -61"
          fill="none"
          stroke="#ffd8ae"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity="0.36"
        />
      </g>

      {/* Head, ear, eye and bridle */}
      <g>
        <path
          d="M 72 -62 C 66 -72 55 -74 50 -69 C 53 -62 62 -57 71 -58 Z"
          fill="url(#ci-deer-head)"
        />
        <path
          d="M 69 -62 C 64 -68 58 -70 55 -68 C 58 -64 63 -61 68 -60 Z"
          fill="#d99f7e"
          opacity="0.72"
        />

        <path
          d="M 62 -55 C 65 -65 76 -70 86 -65 C 92 -62 96 -56 100 -51 C 104 -47 109 -42 110 -38 C 109 -33 103 -30 97 -32 C 89 -34 81 -37 73 -42 C 66 -46 60 -50 62 -55 Z"
          fill="url(#ci-deer-head)"
        />
        {/* Cream muzzle */}
        <path
          d="M 95 -47 C 101 -44 108 -41 110 -38 C 109 -33 103 -30 97 -32 C 96 -37 95 -42 95 -47 Z"
          fill="url(#ci-deer-cream)"
          opacity="0.78"
        />
        {/* Jaw shadow */}
        <path
          d="M 72 -42 C 82 -36 92 -33 101 -31 C 102 -31 104 -32 105 -34 C 102 -28 94 -28 88 -30 C 82 -32 77 -36 72 -42 Z"
          fill="#35190c"
          opacity="0.36"
        />
        {/* Cheek light */}
        <ellipse cx="81" cy="-46" rx="6" ry="4" fill="#ffd7ae" opacity="0.2" />
        {/* Brow and eye */}
        <path
          d="M 83 -56.5 C 85 -58 88 -58 90 -56"
          fill="none"
          stroke="#5a301a"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <ellipse cx="87" cy="-53" rx="2.8" ry="2.4" fill="#1b0f0a" />
        <circle cx="88" cy="-53.8" r="0.95" fill="#ffffff" opacity="0.92" />
        <path
          d="M 83.5 -54.5 C 85 -56.2 88.5 -56.2 90.2 -54.4"
          fill="none"
          stroke="#3a1c0e"
          strokeWidth="0.95"
          strokeLinecap="round"
        />

        {/* Bridle cheek strap and noseband */}
        <path
          d="M 80 -62 C 84 -53 89 -45 96 -37"
          fill="none"
          stroke="url(#ci-leather)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M 93 -52 C 97 -46 99 -40 99 -33"
          fill="none"
          stroke="url(#ci-leather)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="97" cy="-43.6" r="1.5" fill="url(#ci-gold-rich)" stroke="#6c450f" strokeWidth="0.5" />

        {/* Nose: glossy red for the lead reindeer, natural dark for the far one */}
        {lead ? (
          <g>
            <ellipse
              cx="106.5"
              cy="-36.8"
              rx="5.2"
              ry="4.6"
              transform="rotate(-14 106.5 -36.8)"
              fill="url(#ci-nose-red)"
              filter="url(#ci-nose-glow)"
            />
            <circle cx="105" cy="-38.4" r="1.5" fill="#ffffff" opacity="0.82" />
            <circle cx="108.6" cy="-35.2" r="0.9" fill="#ffb3aa" opacity="0.7" />
          </g>
        ) : (
          <g>
            <ellipse
              cx="106.5"
              cy="-36.8"
              rx="4.8"
              ry="4.2"
              transform="rotate(-14 106.5 -36.8)"
              fill="url(#ci-nose-dark)"
            />
            <circle cx="105.2" cy="-38.3" r="1.2" fill="#ffffff" opacity="0.42" />
          </g>
        )}
      </g>

      {/* Wide breast collar, bell and rein ring */}
      <g>
        <path
          d="M 35 -30 C 45 -28 55 -19 60 -4 L 51 2 C 46 -11 38 -19 29 -22 Z"
          fill="url(#ci-collar-red)"
          stroke="#f0c66f"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path
          d="M 36 -27.5 C 45 -25 53 -17 57.5 -5"
          fill="none"
          stroke="#ffe8ae"
          strokeWidth="0.9"
          strokeDasharray="2 2.2"
          opacity="0.85"
        />
        <circle cx="55.5" cy="0.5" r="4.2" fill="url(#ci-gold-rich)" stroke="#68420d" strokeWidth="0.8" />
        <circle cx="54.6" cy="-0.7" r="1.2" fill="#fff4cf" opacity="0.85" />
        <path d="M 54.8 1.8 L 56 3" stroke="#573508" strokeWidth="0.9" strokeLinecap="round" />
        <circle
          cx="43"
          cy="-23"
          r="3.4"
          fill="none"
          stroke="url(#ci-gold-rich)"
          strokeWidth="2"
        />
      </g>
    </g>
  );
}
