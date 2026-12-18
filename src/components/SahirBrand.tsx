import React, { useState } from 'react';

interface SahirEmblemProps {
  className?: string;
  opacity?: number;
}

/**
 * Standalone geometric diamond-hourglass emblem extracted from the Sahir Associates mark.
 */
export const SahirEmblem: React.FC<SahirEmblemProps> = ({
  className = 'w-7 h-7',
  opacity = 1,
}) => (
  <svg
    viewBox="0 0 48 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={opacity < 1 ? { opacity } : undefined}
    aria-hidden="true"
  >
    {/* Top Diamond Crown */}
    <polygon points="24,2 42,14 24,20" fill="#256BB2" />
    <polygon points="24,2 6,14 24,20" fill="#184285" />
    {/* Upper Hourglass Facets */}
    <polygon points="6,14 24,20 24,26" fill="#256BB2" />
    <polygon points="42,14 24,20 24,26" fill="#9BD2E9" />
    {/* Lower Hourglass Facets */}
    <polygon points="24,26 6,38 24,32" fill="#0095D9" />
    <polygon points="24,26 42,38 24,32" fill="#9BD2E9" />
    {/* Bottom Diamond Base */}
    <polygon points="6,38 24,32 24,50" fill="#256BB2" />
    <polygon points="42,38 24,32 24,50" fill="#184285" />
    {/* Crisp Geometric Facet Seams */}
    <polyline
      points="24,2 42,14 24,26 42,38 24,50 6,38 24,26 6,14 24,2"
      stroke="#FFFFFF"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

interface SahirLogoProps {
  organizationName?: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  pillSurface?: boolean;
  className?: string;
}

/**
 * Full horizontal Sahir Associates lockup using the official Sahir Associates asset
 * (with graceful SVG fallback and support for custom organization names).
 * Displayed inside a crisp #FFFFFF container on dark/royal-blue headers so the dark slate wordmark
 * (#3B5563) and blue facets remain 100% legible.
 */
export const SahirLogo: React.FC<SahirLogoProps> = ({
  organizationName = 'Sahir Associates',
  subtitle,
  size = 'md',
  pillSurface = true,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isDefaultSahir =
    organizationName.trim().toLowerCase() === 'sahir associates';
  const words = organizationName.trim().split(/\s+/);
  const primaryWord = isDefaultSahir ? 'SAHIR' : (words[0] || 'SAHIR').toUpperCase();
  const secondaryWord = isDefaultSahir
    ? 'ASSOCIATES'
    : words.slice(1).join(' ').toUpperCase();

  const imgHeightClass =
    size === 'sm' ? 'h-6' : size === 'lg' ? 'h-10' : 'h-8';
  const iconSize =
    size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-9 h-9' : 'w-6 h-6';
  const primaryText =
    size === 'sm'
      ? 'text-xs tracking-[0.14em]'
      : size === 'lg'
        ? 'text-lg tracking-[0.16em]'
        : 'text-sm tracking-[0.15em]';
  const secondaryText =
    size === 'sm'
      ? 'text-[8px] tracking-[0.22em]'
      : size === 'lg'
        ? 'text-[10px] tracking-[0.28em]'
        : 'text-[9px] tracking-[0.24em]';

  const containerCls = pillSurface
    ? 'inline-flex items-center gap-2.5 bg-[#FFFFFF] border border-[#E2E8F0] rounded-[8px] px-2.5 py-1 shadow-xs'
    : 'inline-flex items-center gap-2.5';

  if (isDefaultSahir && !imgFailed) {
    return (
      <div className={`${containerCls} ${className}`}>
        <img
          src="/assets/aistudio/sahir_fe10f315.png"
          alt="Sahir Associates"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${imgHeightClass} w-auto object-contain select-none`}
        />
        {subtitle && (
          <span className="text-[10px] font-medium text-[#3B5563] whitespace-nowrap truncate max-w-[200px] pl-1 border-l border-[#3B5563]/25">
            {subtitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`${containerCls} ${className}`}>
      <SahirEmblem className={`${iconSize} shrink-0`} />
      <div className="flex flex-col leading-none text-left min-w-0">
        <span
          className={`font-display font-bold text-[#3B5563] whitespace-nowrap ${primaryText}`}
        >
          {primaryWord}
        </span>
        {secondaryWord && (
          <span
            className={`font-sans font-semibold text-[#0095D9] whitespace-nowrap mt-0.5 ${secondaryText}`}
          >
            {secondaryWord}
          </span>
        )}
        {subtitle && (
          <span className="text-[10px] font-medium text-[#3B5563] whitespace-nowrap truncate max-w-[200px] mt-0.5">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
};
