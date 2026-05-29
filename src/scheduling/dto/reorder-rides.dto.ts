import { ArrayMinSize, IsArray, IsUUID } from 'class-validator';

export class ReorderRidesDto {
  @IsUUID()
  dayId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  order!: string[];
}
