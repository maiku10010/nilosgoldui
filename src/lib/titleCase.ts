export const titleCase = (value: string) => value.trim().replace(/[\p{L}\p{M}\p{N}]+/gu, word =>
  /^\p{L}/u.test(word) ? word.toLocaleLowerCase("en-PH").replace(/^\p{L}/u, letter => letter.toLocaleUpperCase("en-PH")) : word,
);
