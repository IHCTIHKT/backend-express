import { Op } from 'sequelize';
import { Markup, Telegraf } from 'telegraf';
import { FoodModel } from "../../database/models/food.models";
import { OrderModel, OrderStatus, OrderType } from '../../database/models/order.model';
import { UserModel, UserRole } from '../../database/models/user.model';
import { emailService } from '../../database/models/smtp-training-bot/mail';
import { exampleMail } from '../../database/models/smtp-training-bot/templates/example';

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
  throw new Error('TELEGRAM_BOT_TOKEN не найден в .env');
}

export const telegramBot = new Telegraf(token);

export const mainButtons = [
  [Markup.button.callback('🍔 Заказать еду', 'order_food')],
  [Markup.button.callback('📦 Корзина', 'cart')],
  [Markup.button.callback('❓ Помощь', 'help')],
  [Markup.button.callback('🗒️ Мои заказы', 'orders')],
];

export const mainButton = [Markup.button.callback('⬅️ На главную', 'main')];

telegramBot.command('start', async (ctx) => {
  const telegramId = ctx.from.id;
  const telegramUsername = ctx.from.username || null;

  const findUser = await UserModel.findOne({
    where: {
      telegramId
    }
  });

  if (!findUser) {
    await UserModel.create({telegramId, telegramUsername})
  } else {
    await findUser.update({telegramUsername})
  }

  const admin = await UserModel.findOne({
    where: {
      telegramId,
      role: UserRole.admin,
      isActive: true,
    },
  });

  const buttons = [...mainButtons]

  if (admin) {
    buttons.push([Markup.button.callback('⚙️ Админ-панель', 'admin_panel')]);
  }

  await ctx.sendMessage('🍔 Добро пожаловать в Fake Delivery! Выберите действие 👇', Markup.inlineKeyboard(buttons));
});
telegramBot.action('order_food', async (ctx) => {
  await ctx.answerCbQuery();

  const foods = await FoodModel.findAll();
  console.log('Блюда из БД:', foods);

  const buttons = foods.map((food) => [Markup.button.callback(`${food.name} — ${food.price} ₽`, `food:${food.id}`)]);
  buttons.push(mainButton);
  buttons.push([Markup.button.callback('📦 В корзину', 'cart')]);

  await ctx.sendMessage('🍔 Наше меню:', Markup.inlineKeyboard(buttons));
});

telegramBot.action('main', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = ctx.from.id;

  const admin = await UserModel.findOne({
    where: {
      telegramId,
      role: UserRole.admin,
      isActive: true,
    },
  });

  const buttons = [...mainButtons];

  if (admin) {
    buttons.push([Markup.button.callback('⚙️ Админ-панель', 'admin_panel')]);
  }

  await ctx.sendMessage('🍔 Добро пожаловать в Fake Delivery! Выберите действие 👇', Markup.inlineKeyboard(buttons));
});

telegramBot.action('cart', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = ctx.from.id;

  const findUser = await UserModel.findOne({
    where: {
      telegramId,
      isActive: true,
    },
  });

  if (!findUser) {
    await ctx.sendMessage('Вы не зарегистрированы!');
    return;
  }

  const userCart = findUser.cart || [];

  if (userCart.length === 0) {
    await ctx.sendMessage('Ваша корзина пуста!');
    return;
  }

  const foodItems = userCart.map((item) => item.foodId);
  const foods = await FoodModel.findAll({
    where: {
      id: { [Op.in]: foodItems },
    },
  });
  let total = 0
  let text = '🛒 Ваша корзина:\n';
  for (const food of foods) {
    const cartItem = userCart.find((item) => item.foodId === food.id);
    if (cartItem) {
      total += food.price * cartItem.quantity;
      text += `\n🍽️ ${food.name}\n Количество: ${cartItem.quantity} шт.\n Цена: ${food.price} ₽\n`;
    } else {
      await ctx.sendMessage(`Не удалось найти блюдо ${food.name} в корзине!`);
      return;
    }
  }

  text += `\n💰 Итого: ${total} ₽\n`;

  await ctx.sendMessage(
    text,
    Markup.inlineKeyboard([
      [Markup.button.callback('💸 Оплатить', 'pay')],
      [Markup.button.callback('🗑️ Очистить корзину', 'clear_cart')],
      [Markup.button.callback('🍔 Вернуться в меню', 'order_food')],
    ]),
  );
  return;
});

telegramBot.action('orders', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = ctx.from.id;

  const findUser = await UserModel.findOne({
    where: {
      telegramId,
      isActive: true,
    },
  });

  if (!findUser) {
    await ctx.sendMessage('Вы не зарегистрированы!');
    return;
  }

  const orders = await OrderModel.findAll({
    where: {
      userId: findUser.id,
    },
    order: [['createdAt', 'DESC']],
  });

  if (orders.length === 0) {
    await ctx.sendMessage('У вас пока нет заказов');
    return;
  }

  let text = '📦 Ваши заказы:\n';

  for (const order of orders) {
    text += `📦 Заказ №${order.id}\n`;
    const total = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    for (const item of order.items) {
      text += `\n🍽️ ${item.name}\n Количество: ${item.quantity} шт.\n Цена: ${item.price} ₽\n`;
    }
    text += `\n💰 Итого: ${total} ₽\n`;
  }
  await ctx.sendMessage(text, Markup.inlineKeyboard(mainButton));
});

telegramBot.action('pay', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = ctx.from.id;

  const findUser = await UserModel.findOne({
    where: {
      telegramId,
      isActive: true,
    },
  });

  if (!findUser) {
    await ctx.sendMessage('Вы не зарегистрированы!');
    return;
  }

  const userCart = findUser.cart || [];

  if (userCart.length === 0) {
    await ctx.sendMessage('Ваша корзина пуста!');
    return;
  }

  const foodItems = userCart.map((item) => item.foodId);
  const foods = await FoodModel.findAll({
    where: {
      id: { [Op.in]: foodItems },
    },
  });

  let cartChanged = false;

  for (const food of foods) {
    const cartItem = userCart.find(
      (item) => Number(item.foodId) === Number(food.id)
    );
    if (cartItem) {
      if (cartItem.quantity > food.quantity) {
        cartItem.quantity = food.quantity;
        cartChanged = true;
        await ctx.sendMessage(
          `⚠️ ${food.name} — количество в корзине изменено на ${cartItem.quantity} шт. из-за нехватки товара.`,
        );
      }
    }
  }

  if (cartChanged) {
    findUser.cart = [...userCart];
    findUser.changed('cart', true);
    await findUser.save();
    await ctx.sendMessage(
      '⚠️ Количество некоторых блюд изменилось. Проверьте корзину!',
      Markup.inlineKeyboard([
        [Markup.button.callback('📦 Корзина', 'cart')],
        [Markup.button.callback('⬅️ На главную', 'main')],
      ]),
    );
    return;
  }

  const items = [];

  for (const food of foods) {
    const cartItem = userCart.find((item) => Number(item.foodId) === Number(food.id));
    if (cartItem) {
      items.push({
        foodId: food.id,
        name: food.name,
        quantity: cartItem.quantity,
        price: food.price,
      });
    }
  }

  const order = await OrderModel.create({
    userId: findUser.id,
    items,
    quantity: items.reduce((sum, item) => sum + item.quantity, 0),
    status: OrderStatus.cooking,
    type: OrderType.delivery,
  });

  for (const item of items) {
    const food = foods.find((food) => Number(food.id) === Number(item.foodId));

    if (food) {
      food.quantity -= item.quantity;
      await food.save();
    }
  }

  findUser.cart = [];
  findUser.changed('cart', true);
  await findUser.save();

  await emailService.sendMail({
    from: 'susambik@yandex.ru',
    to: 'pipitor322@gmail.com',
    subject: 'Ваш заказ в FakeDelivery!',
    html: exampleMail.replace('$ORDERNUMBER', String(order.id)),
  });

  await ctx.sendMessage(
    `✅ Заказ №${order.id} успешно оплачен! Спасибо за покупку.`,
    Markup.inlineKeyboard([
      [Markup.button.callback('🗒️ Мои заказы', 'orders')],
      [Markup.button.callback('⬅️ На главную', 'main')],
    ]),
  );
});

telegramBot.action('clear_cart', async (ctx) => {
  await ctx.answerCbQuery();
  const telegramId = ctx.from.id;

  const findUser = await UserModel.findOne({
    where: {
      telegramId,
      isActive: true,
    },
  });

  if (!findUser) {
    await ctx.sendMessage('Вы не зарегистрированы!');
    return;
  }
  findUser.cart = [];
  findUser.changed('cart', true);
  await findUser.save();
    await ctx.editMessageText('🗑️ Корзина успешно очищена!',
      Markup.inlineKeyboard([Markup.button.callback('⬅️ На главную', 'main')],
      ));
});

telegramBot.action(/^food:(\d+)$/, async (ctx) => {
  await ctx.answerCbQuery();

  const foodId = Number(ctx.match[1]);
  console.log('Нажата кнопка блюда:', foodId);

  const food = await FoodModel.findByPk(foodId);

  if (!food) {
    await ctx.sendMessage('Блюдо не найдено!');
    return;
  }

  if (food.quantity === 0) {
    await ctx.sendMessage(`${food.name} нет в наличии!`);
    return;
  }

  const tgUserId = ctx.from.id;
  const user = await UserModel.findOne({
    where: {
      telegramId: tgUserId,
    },
  });

  if (!user) {
    await ctx.sendMessage('Вы не зарегистрированы ');
    return;
  }

  const userCart = user.cart || [];
  const findItems = userCart.find((item) => item.foodId === foodId);

  if (findItems) {
    if (findItems.quantity >= food.quantity) {
      await ctx.sendMessage(`Больше нет ${food.name} в наличии!`);
      return;
    }
    findItems.quantity += 1;
  } else {
    userCart.push({
      foodId: food.id,
      quantity: 1,
    });
  }
  user.cart = [...userCart];
  user.changed('cart', true);
  await user.save();

  await ctx.sendMessage(`Блюдо ${food?.name} добавлено в корзину!`);
});
telegramBot.command('id', (ctx) => {
  console.log('Group id:', ctx.chat.id);
});

telegramBot.command('cooking', async (ctx) => {
  const telegramId = ctx.from.id;

  const admin = await UserModel.findOne({
    where: {
      telegramId,
      role: UserRole.admin,
      isActive: true,
    },
  });
  if (!admin) {
    await ctx.sendMessage('У вас нет доступа к данной команде!');
    return;
  }

  const cookingOrders = await OrderModel.findAll({
    where: {
      status: OrderStatus.cooking,
    },
  });

  if (cookingOrders.length === 0) {
    await ctx.sendMessage('На данный момент заказов в статусе cooking нет!');
    return;
  }

  for (const order of cookingOrders) {
    const message = `
📦 Заказ №${order.id}
🍔 Товар: ${order.items}
🔢 Количество: ${order.quantity}
🚚 Тип: ${order.type}`;

    await ctx.sendMessage(message, {

      parse_mode: 'MarkdownV2',
    });
  }
});

telegramBot.command('delivery', async (ctx) => {
  const telegramId = ctx.from.id;

  const admin = await UserModel.findOne({
    where: {
      telegramId,
      role: UserRole.admin,
      isActive: true,
    },
  });
  if (!admin) {
    await ctx.sendMessage('У вас нет доступа к данной команде!');
    return;
  }

  const deliveringOrders = await OrderModel.findAll({
    where: {
      status: OrderStatus.delivering,
    },
  });

  if (deliveringOrders.length === 0) {
    await ctx.sendMessage('На данный момент заказов в статусе delivering нет!');
    return;
  }

  for (const order of deliveringOrders) {
    const message = `
📦 Заказ №${order.id}
🍔 Товар: ${order.items}
🔢 Количество: ${order.quantity}
🚚 Тип: ${order.type}`;

    await ctx.sendMessage(message, {

      parse_mode: 'MarkdownV2',
    });
  }
});