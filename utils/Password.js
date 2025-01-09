const bcrypt = require('bcryptjs');

const encrypt = async (password="") => {
    try {
        const new_pass = await bcrypt.hash(password, 12);
        return new_pass
    } catch (error) {
        throw error
    }
}

const compare = async (password="", hash="") => {
    try {
        const isValid = await bcrypt.compare(password, hash);
        return isValid
    } catch (error) {
        throw error
    }
}

module.exports = {
    encrypt,
    compare
}