// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

// jsdom has no WebGL or 2D canvas (and logs "not implemented" if asked). Every canvas reports
// "no context" by default, which is the dream field's graceful "none" mode; tests that want the
// WebGL or 2D paths spy on getContext themselves. AudioContext is simply absent in jsdom, so the
// Loom stays silent unless a test injects a fake one.
HTMLCanvasElement.prototype.getContext = function getContext() {
  return null;
};