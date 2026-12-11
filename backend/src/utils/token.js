const jwt = require('jsonwebtoken');

// Creates a signed token that expires in one day
function signToken(user) {
    return jwt.sign(
        {
        id : user._id,
        role : user.role
    },
    process.env.JWT_SECRET,
    {expiresIn : '1d'}
    );
}

module.exports = { signToken };