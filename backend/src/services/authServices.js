const bcrypt = require('bcryptjs');
const User = require('../models/User');
const AppError = require('../utils/AppError');


// Picks only the fields that are safe to send to the client
function toPublicUser(user) {
    return { id: user._id, name: user.name, email: user.email, role: user.role };
  }

// Creates a new user. Public sign-up always creates a normal "user".
async function register({ name, email, password }) {
    if (!name || !email || !password) {
      throw new AppError('name, email and password are required', 400);
    }
  
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      throw new AppError('Email already registered', 409);
    }
  
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashedPassword });
  
    return toPublicUser(user);
  }
  
  async function login({email , password}) {
    if(!email || !password){
      throw new AppError('email and password are required' , 400);
    }

    const user = await User.findOne({email: email.toLowerCase()});
    const passwordMatches = user && (await bcrypt.compare(password, user.password))
    
    if(!passwordMatches){
      throw new AppError('Invalid email or password' , 401);
    }

    const token =  jwt.sign(
      {id: user._id,role:user.role},
      process.env.JWT_SECRET,
      {expiresIn : '1d'}
    );

    return {token , user : toPublicUser(user)};
  }

  module.exports = { register, login , toPublicUser };