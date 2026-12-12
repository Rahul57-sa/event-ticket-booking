function firstLetters(text, count) {
    return String(text).toUpperCase().replace(/[^A-Z]/g, '').padEnd(count, 'X').slice(0, count);
  }
  

  function buildEventCode(name, category, number) {
    return `${firstLetters(name, 3)}${firstLetters(category, 3)}${String(number).padStart(3, '0')}`;
  }
  
  module.exports = { buildEventCode };