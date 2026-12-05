/** @type {import('stylelint').Config} */
export default {
  extends: '@internal/stylelint-config',
  rules: {
    'no-duplicate-selectors': null,
    'no-descending-specificity': null,
  },
}
