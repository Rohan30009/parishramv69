import type { ButtonHTMLAttributes } from 'react';

type Look = 'primary' | 'secondary' | 'quiet';

const looks: Record<Look, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  secondary: 'border border-line bg-white text-ink hover:border-brand-edge hover:bg-page',
  quiet: 'text-brand-bright underline-offset-4 hover:underline',
};

/** Same classes for links that should look like buttons. */
export const buttonClass = (look: Look = 'primary') =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-[15px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${looks[look]}`;

export function Button({ look = 'primary', className = '', type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look }) {
  return <button type={type} className={`${buttonClass(look)} ${className}`} {...rest} />;
}
