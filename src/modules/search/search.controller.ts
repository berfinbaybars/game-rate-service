import { Controller, Get, Query } from '@nestjs/common';
import { SearchQueryDto } from '../../dto/search-query.dto';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
	constructor(private readonly searchService: SearchService) {}

	/** GET /search?q=zel&limit=5 */
	@Get()
	search(@Query() query: SearchQueryDto) {
		return this.searchService.search(query);
	}
}
