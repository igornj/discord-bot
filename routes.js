const express = require('express');
const route = express.Router();

const multer = require('multer');
const upload = multer({ dest: 'uploads/' });

const HomeController = require('./src/Controllers/HomeController');
const LoginController = require('./src/Controllers/LoginController');


//Rotas home
route.get('/', HomeController.index );
route.post('/', upload.single('image'), HomeController.upload );


//Rotas login
route.get('/login', LoginController.index );



module.exports = route;