
const SaveHulier = require("./classes/SaveHulier");
const GetHulier = require("./classes/GetHulier");

module.exports ={
    SaveHulier: async (payload) => {
       try {
           const saveHulier = new SaveHulier();
           return await saveHulier.exec(payload);
       } catch (error) {
           throw error;
       }
    },
    GetHulier: async (payload) => {
       try {
           const getHulier = new GetHulier();
           return await getHulier.one(payload);
       } catch (error) {
           throw error;
       }
    },
    GetHuliers: async (payload) => {
       try {
           const getHulier = new GetHulier();
           return await getHulier.all(payload);
       } catch (error) {
           throw error;
       }
    }
} 