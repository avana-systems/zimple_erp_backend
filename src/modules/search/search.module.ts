import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

/** ⌘K global search (raw SQL over other modules' tables, no models of its own). */
@Module({
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
