import React from "react";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
}

const Card: React.FC<CardProps> = ({ children, className = "", title, subtitle }) => {
  return (
    <div
      className={`bg-card border border-border rounded-xl p-4 sm:p-6 ${className}`}
    >
      {title && (
        <div className="mb-3 sm:mb-4">
          <h3 className="text-base sm:text-lg font-semibold leading-tight" style={{ color: "var(--text-primary, #ffffff)" }}>{title}</h3>
          {subtitle && (
            <p className="text-xs sm:text-sm text-secondary mt-1">{subtitle}</p>
          )}
        </div>
      )}
      {children}
    </div>
  );
};

export default Card;
