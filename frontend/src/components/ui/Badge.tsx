interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted';
  size?: 'sm' | 'md';
  className?: string;
}

const variantStyles: Record<string, string> = {
  default: 'bg-command-border text-command-text',
  success: 'bg-crisis-green/20 text-crisis-green',
  warning: 'bg-crisis-yellow/20 text-crisis-yellow',
  danger: 'bg-crisis-red/20 text-crisis-red',
  info: 'bg-blue-500/20 text-blue-400',
  muted: 'bg-command-border/50 text-command-muted',
};

const sizeStyles: Record<string, string> = {
  sm: 'px-1.5 py-0.5 text-xs',
  md: 'px-2 py-1 text-sm',
};

export function Badge({
  children,
  variant = 'default',
  size = 'sm',
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center font-medium rounded-md ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {children}
    </span>
  );
}

