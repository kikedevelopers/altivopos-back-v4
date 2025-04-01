    const express = require("express");
    const router = express.Router();

    const { GetHulier } = require("../controllers/HuliersController/classes/GetHulier");
    const { SaveHulier } = require("../controllers/HuliersController/classes/SaveHulier");




    router.get("/GetHulier", async (req, res) => {
        try {
            const getHulier = new GetHulier();
            const hauliers = await getHulier.all(req.query);
            res.status(200).json(hauliers);
        } catch (error) {
            res.status(error.status || 500).json({ message: error.message });
        }
    });

    router.post("/SaveHulier", async (req, res) => {
        try {
            const saveHulier = new SaveHulier();
            const new_haulier = await saveHulier.exec(req.body);
            res.status(200).json(new_haulier);
        } catch (error) {
            res.status(error.status || 500).json({ message: error.message });
        }
    });

    module.exports = router;