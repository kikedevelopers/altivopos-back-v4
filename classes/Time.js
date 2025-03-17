module.exports = class Time {
    constructor(){}

    static use(date){
        const dayjs = require('dayjs')
        const customParseFormat = require("dayjs/plugin/customParseFormat");
        dayjs.extend(customParseFormat);
        return dayjs(date, "DD-MM-YYYY")
    }
}