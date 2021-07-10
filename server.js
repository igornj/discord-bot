const express = require('express');
const app = express();
const routes = require('./routes');
const path = require('path');



app.use(express.urlencoded({ extended: true}));
app.use(express.static('./public'));
app.set('views', path.resolve(__dirname, 'src', 'views'));
app.set('view engine', 'ejs');


app.use(routes);


app.listen(3000, () =>{
    console.log('Servidor conectado em http://localhost:3000');
});

