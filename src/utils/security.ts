/**
 * Basic input sanitization to prevent common XSS patterns.
 * While React handles most XSS by default during rendering, 
 * sanitizing inputs before storage is a good defense-in-depth measure.
 */
export const sanitizeInput = (input: string): string => {
  if (!input) return '';
  
  return input
    .trim()
    // Remove script tags and their content
    .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gim, "")
    // Remove inline event handlers (onmouseover, onclick, etc.)
    .replace(/on\w+="[^"]*"/gim, "")
    .replace(/on\w+='[^']*'/gim, "")
    // Remove javascript: pseudo-protocol
    .replace(/javascript:/gim, "")
    // Remove data: pseudo-protocol (except for images if needed, but safer to block by default)
    .replace(/data:/gim, "");
};

/**
 * Validates if a string is within a specific length range.
 */
export const isValidLength = (input: string, min: number, max: number): boolean => {
  const len = input.trim().length;
  return len >= min && len <= max;
};

/**
 * Validates email format on the client side.
 */
export const isValidEmail = (email: string): boolean => {
  const re = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return re.test(email);
};
