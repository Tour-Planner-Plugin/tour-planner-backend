import { ArrayMinSize, IsArray, IsUUID } from 'class-validator';

export class ReorderClustersDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  order!: string[];
}
