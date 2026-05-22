/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "#0a0a0a",
          deep: "#000000",
          soft: "#141414",
        },
        surface: {
          DEFAULT: "#141414",
          raised: "#1a1a1a",
          card: "#1f1f1f",
          hover: "#262626",
          border: "#2a2a2a",
        },
        primary: {
          DEFAULT: "#FF4500",
          50: "#FFF1EB",
          100: "#FFD9C7",
          200: "#FFB392",
          300: "#FF8D5C",
          400: "#FF6B35",
          500: "#FF4500",
          600: "#E63D00",
          700: "#B33000",
          800: "#802300",
          900: "#4D1500",
        },
        accent: {
          DEFAULT: "#FF6B35",
          warm: "#FF8D5C",
          deep: "#E63D00",
        },
        ink: {
          DEFAULT: "#FFFFFF",
          dim: "#9CA3AF",
          muted: "#6B7280",
          faint: "#4B5563",
        },
        success: "#10B981",
        warning: "#F59E0B",
        danger: "#EF4444",
        info: "#3B82F6",
      },
      fontFamily: {
        display: ['"Bebas Neue"', '"Oswald"', "system-ui", "sans-serif"],
        sans: ['"Manrope"', '"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      fontSize: {
        "display-xl": ["3.5rem", { lineHeight: "1.0", letterSpacing: "-0.02em", fontWeight: "700" }],
        "display-lg": ["2.5rem", { lineHeight: "1.05", letterSpacing: "-0.01em", fontWeight: "700" }],
        "display-md": ["2rem", { lineHeight: "1.1", letterSpacing: "0", fontWeight: "700" }],
      },
      borderRadius: {
        xl2: "1.25rem",
        "3xl2": "1.75rem",
      },
      boxShadow: {
        glow: "0 0 32px rgba(255, 69, 0, 0.35)",
        "glow-sm": "0 0 16px rgba(255, 69, 0, 0.25)",
        card: "0 8px 24px rgba(0,0,0,0.4)",
        "inner-line": "inset 0 1px 0 rgba(255,255,255,0.06)",
      },
      backgroundImage: {
        "gradient-primary": "linear-gradient(135deg, #FF6B35 0%, #FF4500 60%, #E63D00 100%)",
        "gradient-card": "linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0) 100%)",
        "gradient-fire": "radial-gradient(circle at 30% 0%, rgba(255,107,53,0.25) 0%, rgba(255,69,0,0.08) 30%, transparent 60%)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        pulse_glow: {
          "0%,100%": { boxShadow: "0 0 0 0 rgba(255,69,0,0.5)" },
          "50%": { boxShadow: "0 0 0 12px rgba(255,69,0,0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 420ms cubic-bezier(0.22,1,0.36,1) both",
        "fade-in": "fade-in 320ms ease-out both",
        "scale-in": "scale-in 280ms cubic-bezier(0.22,1,0.36,1) both",
        shimmer: "shimmer 1.4s infinite",
        pulse_glow: "pulse_glow 2s infinite",
      },
    },
  },
  plugins: [],
};

