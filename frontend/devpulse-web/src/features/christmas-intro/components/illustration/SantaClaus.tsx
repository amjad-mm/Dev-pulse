/**
 * Santa seated in the sleigh (torso, head, beard and hat). The near side of
 * the sleigh is rendered afterwards by SleighIllustration so Santa sits
 * convincingly down inside the cabin rather than floating in front of it.
 */
export function SantaClaus() {
  return (
    <g className="ci-santa">
      {/* Coat torso */}
      <path
        d="M 111 145 C 110 130 124 119 145 118 C 166 117 185 124 194 140 C 202 155 203 175 197 194 L 121 197 C 113 183 110 163 111 145 Z"
        fill="url(#ci-santa-coat)"
        stroke="#6b0a15"
        strokeWidth="1.3"
      />
      {/* Torso shading and lit shoulder */}
      <path
        d="M 114 144 C 115 163 121 181 132 197 L 121 197 C 113 183 110 163 111 145 Z"
        fill="#560813"
        opacity="0.42"
      />
      <path
        d="M 137 124 C 152 122 168 127 181 137"
        fill="none"
        stroke="#ff9c93"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.3"
      />
      <path
        d="M 128 150 C 131 164 137 177 145 187"
        fill="none"
        stroke="#7c0c18"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.3"
      />
      <path
        d="M 192 150 C 197 160 199 170 198 182"
        fill="none"
        stroke="#6d0a16"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.28"
      />

      {/* Black belt with a bevelled gold buckle */}
      <path
        d="M 109 164 C 133 173 165 173 200 162 L 202 175 C 166 186 130 186 111 178 Z"
        fill="#181416"
      />
      <path
        d="M 118 168 C 140 174 169 174 195 166"
        fill="none"
        stroke="#544850"
        strokeWidth="0.95"
        strokeLinecap="round"
        opacity="0.65"
      />
      <g transform="translate(153 172) rotate(-5)">
        <rect
          x="-11.5"
          y="-8.5"
          width="23"
          height="17"
          rx="3"
          fill="url(#ci-gold-rich)"
          stroke="#5d3a09"
          strokeWidth="1.2"
        />
        <rect x="-6.4" y="-4.8" width="12.8" height="9.6" rx="1.5" fill="#2a1510" />
        <path d="M 0 -8 L 0 6.5" stroke="#ffe8ad" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M -9.5 -6.6 C -4 -8.4 4 -8.4 9.5 -6.6"
          fill="none"
          stroke="#fff4cf"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.72"
        />
      </g>

      {/* White fur front placket */}
      <path
        d="M 181 128 C 192 134 198 146 199 158 C 200 172 199 184 196 196 L 184 197 C 190 182 191 168 190 157 C 189 146 183 137 174 131 Z"
        fill="url(#ci-fur)"
        stroke="#d0d9ea"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <g fill="none" stroke="#b9c6dc" strokeWidth="1.2" strokeLinecap="round" opacity="0.65">
        <path d="M 194 143 C 196 150 196 157 195.2 164" />
        <path d="M 194.4 176 C 193.4 182 191.8 188 189.4 192.5" />
      </g>

      {/* Plush fur mantle across both shoulders */}
      <path
        d="M 112 140 C 113 126 127 115 145 114 C 159 111 177 112 190 119 C 199 124 203 135 200 146 C 196 142 191 139 186 138 C 177 134 166 132 153 133 C 139 134 126 140 118 148 C 114 146 112 143 112 140 Z"
        fill="url(#ci-fur)"
        stroke="#d0d9ea"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <g fill="none" strokeLinecap="round">
        <path d="M 143 119 C 152 116 164 116 175 119" stroke="#ffffff" strokeWidth="1.6" opacity="0.9" />
        <path d="M 188 124 C 193 128 196 133 197 138" stroke="#bfcbe0" strokeWidth="1.2" opacity="0.6" />
        <path d="M 124 130 C 129 125 135 122 141 121" stroke="#bfcbe0" strokeWidth="1.2" opacity="0.6" />
        <path d="M 120 139 C 125 135 130 133 136 132" stroke="#ffffff" strokeWidth="1.3" opacity="0.85" />
      </g>

      {/* Back hair curl peeking out under the hat */}
      <path
        d="M 157 83 C 149 90 150 103 160 108 C 158 101 161 94 167 88 Z"
        fill="#f2f5fb"
        stroke="#d0d9e9"
        strokeWidth="0.9"
      />

      {/* Head and ear */}
      <path
        d="M 158 76 C 160 66 174 62 187 66 C 195 69 200 77 201 86 C 205 88 208 92 207 96 C 206 100 201 102 196 102 L 192 108 C 186 114 173 114 164 106 C 156 98 154 86 158 76 Z"
        fill="url(#ci-skin)"
        stroke="#c98a69"
        strokeWidth="0.95"
      />
      <ellipse cx="161.5" cy="94.5" rx="4.3" ry="6.2" fill="#efb792" stroke="#c98662" strokeWidth="0.9" />
      <path
        d="M 160.6 91.6 C 163.4 91.6 164.4 94.6 162.6 97.4"
        fill="none"
        stroke="#c27d5c"
        strokeWidth="1.15"
        strokeLinecap="round"
      />

      {/* Warm cheek */}
      <ellipse cx="183" cy="98" rx="7.2" ry="5" fill="url(#ci-cheek)" />

      {/* Friendly brow, bright eye and smile crinkle */}
      <path
        d="M 182.5 85 C 186.5 82.2 191.5 82.6 195 85.4"
        fill="none"
        stroke="#fbfcff"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <ellipse cx="189" cy="90" rx="2.35" ry="2.8" fill="#2a1711" />
      <circle cx="189.8" cy="89.1" r="0.85" fill="#ffffff" opacity="0.92" />
      <path
        d="M 183.8 94.6 C 186.6 96.4 189.8 96.6 192.6 95.8"
        fill="none"
        stroke="#bd7e60"
        strokeWidth="1"
        strokeLinecap="round"
        opacity="0.68"
      />

      {/* Rosy nose */}
      <ellipse
        cx="202.5"
        cy="95"
        rx="7.4"
        ry="6.2"
        fill="url(#ci-nose-skin)"
        stroke="#c47d5e"
        strokeWidth="1"
      />
      <ellipse cx="200.3" cy="92.6" rx="2.3" ry="1.5" fill="#fff4e8" opacity="0.78" />

      {/* Sweeping white beard with layered locks */}
      <path
        d="M 158 97 C 151 109 153 124 160 137 C 167 148 180 156 192 154 C 203 152 210 143 211 132 C 212 121 207 110 199 104 C 198 112 192 119 183 120 C 174 120 167 115 164 107 C 162 102 160 99 158 97 Z"
        fill="url(#ci-beard)"
        stroke="#c6d1e3"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <g fill="none" strokeLinecap="round">
        <path d="M 162 111 C 164 124 173 138 186 147" stroke="#b5c3d9" strokeWidth="1.8" opacity="0.66" />
        <path d="M 178 122 C 183 132 191 140 200 141" stroke="#bcc9dd" strokeWidth="1.6" opacity="0.6" />
        <path d="M 199 112 C 202 121 200 131 194 139" stroke="#c3cfe1" strokeWidth="1.35" opacity="0.56" />
        <path d="M 158 105 C 159 115 164 126 172 134" stroke="#cbd6e7" strokeWidth="1.2" opacity="0.55" />
        <path d="M 192 110 C 197 116 201 125 201 134" stroke="#ffffff" strokeWidth="1.5" opacity="0.88" />
        <path d="M 170 122 C 174 130 181 138 189 143" stroke="#ffffff" strokeWidth="1.4" opacity="0.84" />
        <path d="M 186 149 C 192 149 197 147 201 144" stroke="#ffffff" strokeWidth="1.3" opacity="0.8" />
      </g>

      {/* Full handlebar moustache tucked beneath the nose */}
      <path
        d="M 191 103 C 183 99.5 172.5 102 167 109.5 C 175 113.8 185 111.5 192 107 Z"
        fill="#f5f8fd"
        stroke="#d2dcec"
        strokeWidth="0.85"
      />
      <path
        d="M 192.5 103 C 200 99.5 210.5 102.5 216 110 C 208 114 198.5 112 192 107.5 Z"
        fill="#ffffff"
        stroke="#d2dcec"
        strokeWidth="0.85"
      />
      <g fill="none" stroke="#cdd8e9" strokeLinecap="round" opacity="0.8">
        <path d="M 180 104.2 C 176 105.6 172.6 107.6 170.4 110" strokeWidth="0.95" />
        <path d="M 199.5 104.4 C 203.6 105.7 207.4 107.8 210.2 110.6" strokeWidth="0.95" />
        <path d="M 194 105.6 C 197 105.2 200 105.6 202.6 106.8" strokeWidth="0.8" />
      </g>

      {/* Stocking cap: drooping crown with a plush fur band and pom-pom */}
      <path
        d="M 204 72 C 200 52 185 36 167 31 C 150 26 134 34 127 50 C 123 59 129 66 138 61 C 147 55 155 58 159 67 C 167 76 189 79 204 72 Z"
        fill="url(#ci-santa-hat)"
        stroke="#7a0c18"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <g fill="none" strokeLinecap="round">
        <path d="M 166 46 C 173 41 182 42 188 50" stroke="#7e0b18" strokeWidth="2" opacity="0.32" />
        <path d="M 189 63 C 194 67 198 70 201 74" stroke="#7e0b18" strokeWidth="1.8" opacity="0.28" />
        <path d="M 150 53 C 157 42 170 35 182 38" stroke="#ffb1a6" strokeWidth="2.4" opacity="0.5" />
        <path d="M 140 58 C 145 54 151 54 155 57" stroke="#ffb1a6" strokeWidth="1.8" opacity="0.4" />
      </g>
      {/* Fur band sitting just above the brow */}
      <path
        d="M 151 69 C 155 58 169 53 186 56 C 197 58 205 63 207 70 C 207 78 198 82 188 79 C 175 75 163 77 155 82 C 148 85 145 77 151 69 Z"
        fill="url(#ci-fur)"
        stroke="#cfd9e9"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <g fill="none" strokeLinecap="round">
        <path d="M 159 65 C 166 61 175 60 183 62" stroke="#ffffff" strokeWidth="1.6" opacity="0.92" />
        <path d="M 186 65 C 191 66 196 68 200 71" stroke="#bcc9de" strokeWidth="1.2" opacity="0.64" />
        <path d="M 162 73 C 166 72 170 71.4 174 71.2" stroke="#bfcbe0" strokeWidth="1.2" opacity="0.62" />
        <path d="M 153 77 C 156 75 159 74 162 73.4" stroke="#ffffff" strokeWidth="1.35" opacity="0.9" />
      </g>
      {/* Pom-pom */}
      <circle cx="125.5" cy="56.5" r="9.6" fill="url(#ci-fur)" stroke="#cdd8e9" strokeWidth="1.1" />
      <g fill="none" strokeLinecap="round">
        <path d="M 120.5 54 C 122.5 51 126.5 51 129.5 53" stroke="#c0cce0" strokeWidth="1.15" opacity="0.65" />
        <path d="M 122.5 60 C 125.5 62 129.5 61 131.5 58" stroke="#c0cce0" strokeWidth="1.15" opacity="0.65" />
        <path d="M 119.5 51 C 122.5 47 127.5 46 131.5 48" stroke="#ffffff" strokeWidth="1.5" opacity="0.9" />
      </g>
    </g>
  );
}

/**
 * Santa's rein arm is rendered above the near side of the sleigh so his
 * mittened hand reaches naturally over the prow towards the reins.
 */
export function SantaReinsArm() {
  return (
    <g className="ci-santa-arm">
      {/* Sleeve */}
      <path
        d="M 175 128 C 188 124 200 128 213 131 C 221 133 229 129 236 125 L 241 135 C 232 143 219 148 207 145 C 193 142 180 141 171 137 C 168 133 170 129 175 128 Z"
        fill="url(#ci-santa-sleeve)"
        stroke="#6b0a15"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M 183 131 C 196 133 208 136 220 134"
        fill="none"
        stroke="#ffb0a8"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.36"
      />
      <path
        d="M 177 139 C 192 144 208 146 224 139"
        fill="none"
        stroke="#7a0c18"
        strokeWidth="1.9"
        strokeLinecap="round"
        opacity="0.34"
      />

      {/* Fur shoulder cap blending the arm into the coat */}
      <path
        d="M 164 132 C 167 122 180 117 191 121 C 198 124 200 133 194 139 C 186 144 173 141 164 132 Z"
        fill="url(#ci-fur)"
        stroke="#d0d9ea"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <g fill="none" strokeLinecap="round">
        <path d="M 171 127 C 175 123 181 121.6 186 122.4" stroke="#ffffff" strokeWidth="1.35" opacity="0.9" />
        <path d="M 185 134 C 188 134 191 132.8 193 130.6" stroke="#bfcbe0" strokeWidth="1.15" opacity="0.64" />
      </g>

      {/* Fur cuff */}
      <g transform="rotate(-20 235 131)">
        <rect
          x="228.5"
          y="120"
          width="13.5"
          height="22"
          rx="6.6"
          fill="url(#ci-fur)"
          stroke="#cfd9e9"
          strokeWidth="1.1"
        />
        <path
          d="M 232 125 C 234 123.5 236.5 123.8 238 125.6"
          fill="none"
          stroke="#bfcbe0"
          strokeWidth="1.1"
          strokeLinecap="round"
          opacity="0.66"
        />
        <path
          d="M 232 138 C 234.5 139.5 237 139 239 137"
          fill="none"
          stroke="#bfcbe0"
          strokeWidth="1.1"
          strokeLinecap="round"
          opacity="0.66"
        />
      </g>

      {/* Mittened hand gripping the reins */}
      <path
        d="M 238 124 C 242 118.5 251 118 255 123 C 258 127 255 132 250 133 C 251 136 248 140 243 139 C 239 137 236 130 238 124 Z"
        fill="url(#ci-glove)"
        stroke="#08080c"
        strokeWidth="1.1"
      />
      <path
        d="M 242 123 C 246 121 250 122 252.5 124"
        fill="none"
        stroke="#6b6d7d"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.72"
      />
      <path
        d="M 247 131 C 250.5 130.8 253 132.6 253.2 136"
        fill="none"
        stroke="#08080c"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </g>
  );
}
