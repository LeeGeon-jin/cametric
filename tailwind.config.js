/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './js/**/*.js'],
  safelist: [
    'ml-auto',
    'mr-auto',
    'basis-full',
    'flex-nowrap',
    'max-h-[20vh]',
    'max-h-[28vh]',
    'min-h-[40vh]',
    'text-[9px]',
    'text-[10px]',
    'w-[min(11rem,42vw)]',
    'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]',
    'grid-cols-[1fr_auto_1fr]',
  ],
  theme: { extend: {} },
  plugins: [],
}
