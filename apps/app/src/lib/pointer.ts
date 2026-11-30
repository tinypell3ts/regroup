// A touch screen with no mouse: a press and hold drags, so there's no right-click menu.
export const isTouchOnly = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(any-pointer: fine)").matches;
