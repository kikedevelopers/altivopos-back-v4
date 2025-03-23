const maskString = (value, n=4) => {
        if (value.length <= n) {
            return value; // Si no, devuelve el string completo
        }
        const mask = '*'.repeat(value.length - n);
        const free_characters = value.slice(-n);
        return `${mask}${free_characters}`
}

module.exports = maskString