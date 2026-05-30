import React from 'react';

interface AuroraBackgroundProps {
  className?: string;
  showGrid?: boolean;
}

export const AuroraBackground: React.FC<AuroraBackgroundProps> = ({ 
  className = '', 
  showGrid = true 
}) => {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {showGrid && <div className="lp-bg-grid opacity-60" />}
      <div className="lp-spotlight lp-spotlight--a" />
      <div className="lp-spotlight lp-spotlight--b" />
      <div className="lp-spotlight lp-spotlight--c" />
      <div className="lp-spotlight lp-spotlight--d" />
    </div>
  );
};
