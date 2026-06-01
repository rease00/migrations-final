import React from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'cyan' | 'purple';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  isLoading?: boolean;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  isLoading = false,
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center gap-2 rounded-2xl font-black uppercase tracking-widest transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 text-[10px]';

  const variants = {
    primary:
      'border border-white/10 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 text-white shadow-[0_0_20px_rgba(99,102,241,0.3)] hover:shadow-[0_0_30px_rgba(99,102,241,0.5)] focus:ring-indigo-500/40',
    cyan:
      'border border-white/10 bg-gradient-to-r from-cyan-600 to-blue-700 text-white shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_30px_rgba(6,182,212,0.5)] focus:ring-cyan-500/40',
    purple:
      'border border-white/10 bg-gradient-to-r from-purple-500 to-fuchsia-600 text-white shadow-[0_0_20px_rgba(168,85,247,0.3)] hover:shadow-[0_0_30px_rgba(168,85,247,0.5)] focus:ring-purple-500/40',
    secondary:
      'border border-white/10 bg-slate-900/60 text-slate-100 hover:bg-slate-800 focus:ring-white/20 backdrop-blur-md',
    ghost:
      'border-transparent bg-transparent text-slate-400 hover:text-white hover:bg-white/5 focus:ring-white/10',
    danger:
      'border border-rose-500/20 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 focus:ring-rose-500/40',
  };

  const sizes = {
    sm: 'h-9 px-4',
    md: 'h-11 px-6',
    lg: 'h-14 px-8 text-xs',
  };

  return (
    <motion.button
      whileHover={{ scale: 1.02, y: -1 }}
      whileTap={{ scale: 0.98 }}
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && <Loader2 className="animate-spin" size={size === 'sm' ? 12 : 14} />}
      {!isLoading && icon && <span>{icon}</span>}
      {children}
    </motion.button>
  );
};
