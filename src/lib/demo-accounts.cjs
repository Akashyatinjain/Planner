const demoPasswords = new Map([
  ["admin@tripcraft.ai", "Admin@12345!"],
  ["alex@tripcraft.ai", "Traveler@123!"],
]);

exports.demoPasswordFor = (email) => demoPasswords.get(email);
