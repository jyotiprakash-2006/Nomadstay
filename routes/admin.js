const express = require("express");
const router = express.Router();
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn, isAdmin } = require("../middleware.js");
const adminController = require("../controllers/admin.js");

router.get("/", isLoggedIn, isAdmin, wrapAsync(adminController.dashboard));

module.exports = router;
