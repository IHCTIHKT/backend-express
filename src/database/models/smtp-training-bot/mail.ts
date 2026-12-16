import 'dotenv/config';
import nodemailer from 'nodemailer';
import { exampleMail } from './templates/example';

export const emailService = nodemailer.createTransport({
  service: 'yandex',
  host: 'smtp.yandex.ru',
  port: 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});