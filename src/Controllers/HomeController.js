const multer = require('multer');
const { uploadFile } = require('../../awsUploadObjects');
const path = require('path');

exports.index = (req, res) =>{
    res.render('index');
}

exports.upload = async (req, res) =>{
    const file = req.file;
    const result = await uploadFile(file)
    res.send(`Upload realizado com sucesso`); 
    console.log(result);
       
}





