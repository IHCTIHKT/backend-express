import { Column, DataType, Model, Table } from 'sequelize-typescript';

export enum UserRole {
  user = 'user',
  admin = 'admin',
}


@Table({ tableName: 'users' })
export class UserModel extends Model {
  @Column({
    type: DataType.INTEGER,
    primaryKey: true,
    allowNull: false,
    autoIncrement: true,
  })
  public id: number;

  @Column({ type: DataType.STRING, allowNull: true })
  public email: string | null;

  @Column({ type: DataType.STRING, allowNull: true })
  public password: string | null;

  @Column({ type: DataType.ENUM, values: Object.values(UserRole), allowNull: false, defaultValue: UserRole.user })
  public role: UserRole;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true })
  public isActive: boolean;

  @Column({ type: DataType.STRING, allowNull: true })
  public address: string | null;

  @Column({ type: DataType.BIGINT, allowNull: true })
  public telegramId: string | null;

  @Column({ type: DataType.STRING, allowNull: true })
  public telegramUsername: string | null;

  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] })
  public cart: { foodId: number; quantity: number }[];
}
