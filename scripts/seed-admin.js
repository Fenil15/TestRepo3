#!/usr/bin/env node
require(dotenv).config();
const { prisma } = require(../src/models/user);
const { hashPassword } = require(../src/utils/passwords);

async function main(){
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if(!email || !password){
    console.error(Set
