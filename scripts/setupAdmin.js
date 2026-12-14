if (process.env.NODE_ENV !== "production") {
  require("dotenv").config();
}

const mongoose = require("mongoose");
const User = require("../models/user.js");

async function setupAdmin() {
  const mongoUrl = process.env.MONGO_URL;
  const adminUsername = (process.env.ADMIN_USERNAME || "").trim();
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim();
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  const requestedRole =
    process.argv.includes("--superadmin") || (process.env.ADMIN_ROLE || "").trim().toLowerCase() === "superadmin"
      ? "superadmin"
      : "admin";

  if (!mongoUrl) {
    console.error("Error: MONGO_URL is not set in environment.");
    process.exit(1);
  }

  if (!adminUsername && !adminEmail) {
    console.error("Error: Set ADMIN_USERNAME (and/or ADMIN_EMAIL) environment variable.");
    process.exit(1);
  }

  if (!adminPassword || adminPassword.length < 8) {
    console.error("Error: ADMIN_PASSWORD must be provided and at least 8 characters long.");
    process.exit(1);
  }

  mongoose.set("strictQuery", false);
  await mongoose.connect(mongoUrl);

  try {
    const lookupConditions = [];
    if (adminUsername) lookupConditions.push({ username: adminUsername });
    if (adminEmail) lookupConditions.push({ email: adminEmail });

    let user = await User.findOne({ $or: lookupConditions });

    if (user) {
      user.role = requestedRole;
      user.isBlocked = false;
      if (adminEmail && !user.email) {
        user.email = adminEmail;
      }
      await user.setPassword(adminPassword);
      await user.save();
      console.log(`Role "${requestedRole}" assigned and password reset for user "${user.username}".`);
    } else {
      if (!adminUsername || !adminEmail) {
        console.error(
          "Error: Creating a new admin account requires both ADMIN_USERNAME and ADMIN_EMAIL.",
        );
        process.exitCode = 1;
        return;
      }
      const newAdmin = new User({
        username: adminUsername,
        email: adminEmail,
        role: requestedRole,
        isBlocked: false,
      });
      await User.register(newAdmin, adminPassword);
      console.log(`New "${requestedRole}" account "${adminUsername}" created successfully.`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

setupAdmin().catch((err) => {
  console.error("Admin setup failed:", err.message);
  process.exit(1);
});
