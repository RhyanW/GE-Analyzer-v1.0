/** @type {import('tailwindcss').Config} */

// Colours are CSS variables holding "R G B" channels (see index.css), so
// opacity modifiers like bg-osrs-gold/20 work.
const token = name => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
    content: [
        "./index.html",
        "./components/**/*.{js,ts,jsx,tsx}",
        "./pages/**/*.{js,ts,jsx,tsx}",
        "./utils/**/*.{js,ts,jsx,tsx}",
        "./hooks/**/*.{js,ts,jsx,tsx}",
        "./config/**/*.{js,ts,jsx,tsx}",
        "./services/**/*.{js,ts,jsx,tsx}",
        "./*.{js,ts,jsx,tsx}"
    ],
    theme: {
        extend: {
            colors: {
                osrs: {
                    bg: token('bg'),            // page background
                    panel: token('panel'),      // panels
                    card: token('card'),        // cards inside panels
                    raised: token('raised'),    // inputs, hover states
                    border: token('border'),
                    'border-strong': token('border-strong'),
                    gold: token('gold'),        // primary accent (coin gold)
                    'gold-light': token('gold-light'),
                    yellow: token('yellow'),    // OSRS highlight yellow
                    orange: token('orange'),    // OSRS orange
                    red: token('red'),
                    green: token('green'),
                    magic: token('magic'),
                    blue: token('blue'),
                    text: token('text'),
                    light: token('text'),
                    lighter: token('muted'),
                    muted: token('muted'),
                },
                // Warm "stone" neutrals so existing gray-* classes match the theme
                gray: {
                    50: '#f8f4ec',
                    100: '#efe7d6',
                    200: '#e0d4bc',
                    300: '#c8b99d',
                    400: '#aa9b80',
                    500: '#8a7e69',
                    600: '#695f50',
                    700: '#4b4338',
                    800: '#332d25',
                    900: '#221e18',
                    950: '#16130f',
                },
            },
            fontFamily: {
                fantasy: ['Cinzel', 'Georgia', 'serif'],
                body: ['Inter', 'system-ui', 'sans-serif'],
                sans: ['Inter', 'system-ui', 'sans-serif'],
                // Numbers use Inter with tabular figures (index.css), cleaner than a code font
                mono: ['Inter', 'system-ui', 'sans-serif'],
            },
            boxShadow: {
                // Bevelled stone edge: light top lip, dark bottom, soft drop
                stone: 'inset 0 1px 0 0 rgb(255 240 210 / 0.05), inset 0 -1px 0 0 rgb(0 0 0 / 0.35), 0 8px 24px -12px rgb(0 0 0 / 0.7)',
                glow: '0 0 0 1px rgb(var(--c-gold) / 0.35), 0 6px 24px -6px rgb(var(--c-gold) / 0.35)',
            },
            keyframes: {
                'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
                'fade-in-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
                'fade-in-right': { from: { opacity: '0', transform: 'translateX(12px)' }, to: { opacity: '1', transform: 'none' } },
                swing: { '0%,100%': { transform: 'rotate(0)' }, '25%': { transform: 'rotate(12deg)' }, '75%': { transform: 'rotate(-12deg)' } },
            },
            animation: {
                'fade-in': 'fade-in 0.3s ease-out both',
                in: 'fade-in-up 0.25s ease-out both',
                'fade-in-up': 'fade-in-up 0.35s ease-out both',
                'fade-in-right': 'fade-in-right 0.35s ease-out both',
                swing: 'swing 1.2s ease-in-out infinite',
            },
        },
    },
    plugins: [],
}
