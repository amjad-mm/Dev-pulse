const SHELL_PATH =
  'M 47 133 C 56 120 78 114 87 128 C 92 136 89 148 81 156 C 78 159 74 161 70 162 C 79 174 95 181 108 183 C 142 191 188 192 224 183 C 246 177 259 164 264 148 C 266 141 270 137 275 135 C 286 132 295 141 295 154 C 295 170 284 185 268 198 C 248 213 216 222 177 224 L 109 224 C 82 222 60 209 46 188 C 35 172 35 149 42 135 Z';

const RUNNER_PATH =
  'M 58 242 C 52 230 38 230 31 239 C 25 248 34 256 49 255 L 205 255 C 238 255 262 240 272 213 C 276 203 274 194 266 190';

const RIM_PATH =
  'M 70 162 C 79 174 95 181 108 183 C 142 191 188 192 224 183 C 246 177 259 164 264 148 C 266 141 270 137 275 135';

const BOTTOM_TRIM_PATH =
  'M 47 189 C 62 207 84 218 110 221 L 177 222 C 215 220 246 211 266 196';

function RunnerPath({
  stroke,
  strokeWidth,
  opacity,
  transform,
}: {
  stroke: string;
  strokeWidth: number;
  opacity?: number;
  transform?: string;
}) {
  return (
    <path
      d={RUNNER_PATH}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={opacity}
      transform={transform}
    />
  );
}

/** Polished brass runners, graceful struts and trailing speed glints. */
export function SleighUndercarriage() {
  return (
    <g className="ci-sleigh-undercarriage">
      {/* Delicate trailing streaks reinforce forward flight */}
      <g fill="none" strokeLinecap="round" className="ci-sleigh-streaks">
        <path
          d="M 4 235 C 17 230 32 232 46 237"
          stroke="url(#ci-streak-gold)"
          strokeWidth="2.2"
          opacity="0.68"
        />
        <path
          d="M 11 246 C 22 243 33 244 43 248"
          stroke="url(#ci-streak-gold)"
          strokeWidth="1.6"
          opacity="0.5"
        />
        <path
          d="M 0 224 C 9 221 18 221 26 224"
          stroke="url(#ci-streak-gold)"
          strokeWidth="1.5"
          opacity="0.4"
        />
      </g>

      {/* Runner */}
      <RunnerPath stroke="#341a06" strokeWidth={8.6} opacity={0.4} transform="translate(0 2.6)" />
      <RunnerPath stroke="#5a3609" strokeWidth={8.8} />
      <RunnerPath stroke="url(#ci-gold-runner)" strokeWidth={6.4} />
      <RunnerPath stroke="#fff4d0" strokeWidth={1.6} opacity={0.72} transform="translate(-0.3 -0.9)" />
      <RunnerPath stroke="#7a4a0e" strokeWidth={1.1} opacity={0.45} transform="translate(0 2.2)" />

      {/* Back curl */}
      <path
        d="M 44 239 C 38 235 33 240 35 245 C 37 250 44 249 45 244"
        fill="none"
        stroke="url(#ci-gold-rich)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Swept front support strut */}
      <g fill="none" strokeLinecap="round">
        <path d="M 98 204 C 88 215 82 232 85 250" stroke="#43230a" strokeWidth="8.4" opacity="0.38" transform="translate(0 2)" />
        <path d="M 98 204 C 88 215 82 232 85 250" stroke="#5a3609" strokeWidth="8" />
        <path d="M 98 204 C 88 215 82 232 85 250" stroke="url(#ci-gold-rich)" strokeWidth="5.6" />
        <path d="M 96.4 207 C 88 217 83.6 232 86 247" stroke="#fff2c8" strokeWidth="1.3" opacity="0.65" />

        <path d="M 219 199 C 225 214 225 233 218 251" stroke="#43230a" strokeWidth="8.4" opacity="0.38" transform="translate(0 2)" />
        <path d="M 219 199 C 225 214 225 233 218 251" stroke="#5a3609" strokeWidth="8" />
        <path d="M 219 199 C 225 214 225 233 218 251" stroke="url(#ci-gold-rich)" strokeWidth="5.6" />
        <path d="M 220.4 202 C 224.6 215 224.4 232 219 247" stroke="#fff2c8" strokeWidth="1.3" opacity="0.62" />

        {/* Decorative brace near the rear curl */}
        <path
          d="M 86 207 C 96 214 107 214 118 205"
          stroke="#6a3f0c"
          strokeWidth="4.6"
          opacity="0.5"
        />
        <path
          d="M 86 205.8 C 96 212.8 107 212.8 118 203.8"
          stroke="url(#ci-gold-rich)"
          strokeWidth="3"
        />

        {/* Scroll at the tip of the front runner */}
        <path
          d="M 267 210 C 276 204 281 194 276 187 C 272 182 265 185 265 191 C 265 196 271 198 273 193"
          stroke="#5a3609"
          strokeWidth="4.4"
          opacity="0.55"
        />
        <path
          d="M 267 209 C 276 203 281 193 276 186 C 272 181 265 184 265 190 C 265 195 271 197 273 192"
          stroke="url(#ci-gold-rich)"
          strokeWidth="2.8"
        />
      </g>
    </g>
  );
}

/** Darker far-side shell and the cabin shadow behind Santa and the gifts. */
export function SleighFarShell() {
  return (
    <g className="ci-sleigh-far-shell">
      <g transform="translate(-2 -7)">
        <path d={SHELL_PATH} fill="url(#ci-sleigh-far)" stroke="#43050d" strokeWidth="1.7" />
        <path
          d={RIM_PATH}
          fill="none"
          stroke="#e1ac4a"
          strokeWidth="1.7"
          strokeLinecap="round"
          opacity="0.5"
        />
      </g>
      <path
        d="M 68 150 C 102 168 152 177 214 174 C 236 172 250 164 262 150 L 256 194 L 104 202 Z"
        fill="url(#ci-sleigh-interior)"
      />
    </g>
  );
}

/** Two carefully wrapped gifts tucked behind Santa. */
export function SleighGifts() {
  return (
    <g className="ci-sleigh-gifts">
      {/* Emerald parcel tucked into the front of the cabin */}
      <g transform="rotate(3 243 160)">
        <rect x="229" y="146" width="29" height="40" rx="2.4" fill="url(#ci-gift-green)" stroke="#082f23" strokeWidth="1.1" />
        <rect x="230.6" y="148" width="3.6" height="31" rx="1.8" fill="#b8f1d8" opacity="0.18" />
        <rect x="227" y="140" width="33" height="10.5" rx="2.2" fill="url(#ci-gift-green)" stroke="#082f23" strokeWidth="1.1" />
        <rect x="228.5" y="141.4" width="28" height="2.4" rx="1.2" fill="#9ee8c8" opacity="0.25" />
        <rect x="240.6" y="140" width="6" height="12" fill="url(#ci-gift-ribbon)" />
        <rect x="240.6" y="150.5" width="6" height="33" fill="url(#ci-gift-ribbon)" opacity="0.88" />
        <rect x="227" y="145.2" width="33" height="3.8" fill="url(#ci-gift-ribbon)" />
        {/* Champagne bow */}
        <path
          d="M 243.6 139.4 C 236.4 133.4 231 136.8 234.2 141.6 C 236.6 144.6 241 142 243.6 139.4 Z"
          fill="#ffe7ab"
          stroke="#a97720"
          strokeWidth="0.75"
        />
        <path
          d="M 243.6 139.4 C 250.8 133.4 256.2 136.8 253 141.6 C 250.6 144.6 246.2 142 243.6 139.4 Z"
          fill="#f8d98c"
          stroke="#a97720"
          strokeWidth="0.75"
        />
        <circle cx="243.6" cy="139.6" r="2.2" fill="#fff0c2" stroke="#a97720" strokeWidth="0.75" />
      </g>

      {/* Navy parcel with a champagne bow */}
      <g transform="rotate(4 98 152)">
        <rect x="83" y="123" width="30" height="60" rx="2.6" fill="url(#ci-gift-navy)" stroke="#0b1b43" strokeWidth="1.1" />
        <rect x="84.6" y="125" width="3.6" height="49" rx="1.8" fill="#b8d0ff" opacity="0.16" />
        {/* Discreet gold constellation print */}
        <g fill="#f3cf7d" opacity="0.55">
          <circle cx="88.5" cy="137" r="1.05" />
          <circle cx="91.5" cy="151" r="0.85" />
          <circle cx="105.8" cy="141" r="1" />
          <circle cx="107.4" cy="157" r="0.85" />
          <circle cx="88.8" cy="165" r="0.85" />
        </g>
        <rect x="80" y="117" width="36" height="12" rx="2.4" fill="url(#ci-gift-navy)" stroke="#0b1b43" strokeWidth="1.1" />
        <rect x="81.6" y="118.6" width="31" height="2.6" rx="1.3" fill="#b8d0ff" opacity="0.22" />
        <rect x="95" y="117" width="6.2" height="14" fill="url(#ci-gift-ribbon)" />
        <rect x="95" y="132" width="6.2" height="52" fill="url(#ci-gift-ribbon)" opacity="0.88" />
        <rect x="80" y="122.6" width="36" height="4.2" fill="url(#ci-gift-ribbon)" />
        {/* Satin bow */}
        <path
          d="M 98 116.4 C 89.4 108.8 82.5 113.4 86.8 119.4 C 90 123.2 95.4 119.8 98 116.4 Z"
          fill="#ffe7ab"
          stroke="#a97720"
          strokeWidth="0.8"
        />
        <path
          d="M 98 116.4 C 106.6 108.8 113.5 113.4 109.2 119.4 C 106 123.2 100.6 119.8 98 116.4 Z"
          fill="#f8d98c"
          stroke="#a97720"
          strokeWidth="0.8"
        />
        <path d="M 90.4 115 C 92.5 116 94.8 116.8 96.6 116.8" fill="none" stroke="#a97720" strokeWidth="0.8" opacity="0.65" />
        <path d="M 105.6 115 C 103.5 116 101.2 116.8 99.4 116.8" fill="none" stroke="#a97720" strokeWidth="0.8" opacity="0.65" />
        <circle cx="98" cy="116.6" r="2.5" fill="#fff0c2" stroke="#a97720" strokeWidth="0.8" />
      </g>
    </g>
  );
}

/** Glossy crimson near-side shell with hand-drawn gold filigree. */
export function SleighNearShell() {
  return (
    <g className="ci-sleigh-near-shell">
      {/* Shell base */}
      <path d={SHELL_PATH} fill="url(#ci-sleigh-lacquer)" stroke="#5f0813" strokeWidth="1.8" strokeLinejoin="round" />

      {/* Depth, gloss and lacquer reflections clipped to the shell */}
      <g clipPath="url(#ci-sleigh-shell-clip)">
        {/* Lower shadow gives the hull volume */}
        <path
          d="M 42 186 C 58 211 84 221 110 223 L 177 223 C 218 220 250 211 273 192 L 264 201 C 242 217 214 225 177 227 L 109 227 C 82 224 57 211 42 186 Z"
          fill="#36040a"
          opacity="0.55"
        />
        {/* Long glossy highlight under the rim */}
        <path
          d="M 102 191 C 141 199 190 200 229 188 C 246 183 258 173 267 160 C 263 175 250 188 228 196 C 190 208 142 206 101 198 Z"
          fill="url(#ci-sleigh-sheen)"
        />
        {/* Prow glow */}
        <path
          d="M 272 144 C 282 138 290 146 289 158 C 288 170 280 181 271 189 C 277 177 280 164 278 154 C 277 150 275 146 272 144 Z"
          fill="#ffd9d0"
          opacity="0.34"
        />
        {/* Back scroll glow */}
        <path
          d="M 53 132 C 60 122 75 120 82 130 C 85 136 82 145 76 150 C 79 141 76 132 68 129 C 62 128 57 131 53 136 Z"
          fill="#ffb3a8"
          opacity="0.38"
        />
        {/* Soft specular sweep along the side */}
        <path
          d="M 122 201 C 158 206 196 203 226 192"
          fill="none"
          stroke="#ffd6cb"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.28"
        />

        {/* Filigree scrolls flanking the central medallion */}
        <g fill="none" stroke="url(#ci-gold-rich)" strokeLinecap="round">
          <path
            d="M 106 201 C 117 195 131 194 142 199 C 148 202 153 203 157 202"
            strokeWidth="2"
          />
          <path
            d="M 178 202 C 189 197 201 193 216 194 C 224 195 232 198 240 203"
            strokeWidth="2"
          />
          <path
            d="M 122 211 C 132 215 145 217 160 215"
            strokeWidth="1.25"
            opacity="0.72"
          />
          <path
            d="M 176 215 C 190 216 203 213 214 208"
            strokeWidth="1.25"
            opacity="0.72"
          />
          <path
            d="M 108 199 C 104 197 101 193 103 190"
            strokeWidth="1.4"
            opacity="0.72"
          />
          <path
            d="M 240 201 C 244 199 246 195 244 192"
            strokeWidth="1.4"
            opacity="0.72"
          />
        </g>

        {/* Central star medallion */}
        <g transform="translate(167 204)">
          <circle r="8.6" fill="#690b16" stroke="url(#ci-gold-rich)" strokeWidth="1.8" />
          <circle r="5.9" fill="none" stroke="#f2ca75" strokeWidth="0.8" opacity="0.75" />
          <path
            d="M 0 -6.4 L 1.7 -1.7 L 6.4 0 L 1.7 1.7 L 0 6.4 L -1.7 1.7 L -6.4 0 L -1.7 -1.7 Z"
            fill="#ffe9ad"
          />
          <circle r="1.25" fill="#fff9e6" />
        </g>

        {/* Prow filigree spiral */}
        <g fill="none" stroke="url(#ci-gold-rich)" strokeLinecap="round">
          <path
            d="M 268 143 C 272 135 283 132 290 141 C 296 150 291 163 281 166 C 274 168 269 162 271 155 C 273 150 279 150 282 154 C 283 157 281 160 278 160"
            strokeWidth="2.5"
          />
          <path
            d="M 273 138 C 282 135 290 142 292 151"
            stroke="#ffe7ac"
            strokeWidth="0.9"
            opacity="0.65"
          />
        </g>

        {/* Back scroll spiral */}
        <g fill="none" stroke="url(#ci-gold-rich)" strokeLinecap="round">
          <path
            d="M 52 138 C 56 124 74 118 83 128 C 89 136 85 149 76 156"
            strokeWidth="2.4"
          />
          <path
            d="M 63 135 C 68 128 77 130 78 138 C 79 145 72 149 67 146 C 63 143 64 138 68 138 C 70 138 71 140 70 142"
            strokeWidth="1.8"
          />
          <path
            d="M 55 130 C 62 121 75 118 83 126"
            stroke="#ffe7ac"
            strokeWidth="0.85"
            opacity="0.6"
          />
        </g>
      </g>

      {/* Gold edging */}
      <path
        d={RIM_PATH}
        fill="none"
        stroke="url(#ci-gold-line)"
        strokeWidth="3.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={RIM_PATH}
        fill="none"
        stroke="#fff4d2"
        strokeWidth="0.95"
        strokeLinecap="round"
        opacity="0.75"
        transform="translate(0 -0.8)"
      />
      <path
        d={BOTTOM_TRIM_PATH}
        fill="none"
        stroke="url(#ci-gold-line)"
        strokeWidth="2.9"
        strokeLinecap="round"
        opacity="0.95"
      />
      <path
        d={BOTTOM_TRIM_PATH}
        fill="none"
        stroke="#5d390c"
        strokeWidth="4.6"
        strokeLinecap="round"
        opacity="0.22"
        transform="translate(0 1.8)"
      />

      {/* Small polished rivets tracing the upper rim */}
      <g fill="#ffe8ad">
        <circle cx="114" cy="186" r="1.5" opacity="0.9" />
        <circle cx="134" cy="189.4" r="1.75" opacity="0.92" />
        <circle cx="154" cy="190.7" r="1.8" opacity="0.9" />
        <circle cx="193" cy="190" r="1.75" opacity="0.88" />
        <circle cx="214" cy="187.6" r="1.6" opacity="0.86" />
        <circle cx="235" cy="181.5" r="1.5" opacity="0.84" />
      </g>
    </g>
  );
}
