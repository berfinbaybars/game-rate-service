import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ParseIdPipe } from "../../common/pipes/parse-id.pipe";
import { ViewerId, ViewerIdPipe } from "../../security/viewer-id.pipe";
import { PaginationQueryDto } from "../../dto/pagination-query.dto";
import { CreateReviewDto } from "../../dto/reviews/create-review.dto";
import { UpdateReviewDto } from "../../dto/reviews/update-review.dto";
import { ReviewsService } from "./reviews.service";

@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get("reviews/:id")
  findOne(@Param("id", ParseIdPipe) id: number) {
    return this.reviews.findOne(id);
  }

  @Get("games/:id/reviews")
  gameReviews(
    @Param("id", ParseIdPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.reviews.listForGame(id, query);
  }

  @Get("users/:id/reviews")
  userReviews(
    @Param("id", ParseIdPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.reviews.listForUser(id, query);
  }

  @Post("reviews")
  create(@ViewerId(ViewerIdPipe) userId: number, @Body() dto: CreateReviewDto) {
    return this.reviews.create(userId, dto);
  }

  @Post("reviews/:id")
  update(
    @Param("id", ParseIdPipe) id: number,
    @ViewerId(ViewerIdPipe) userId: number,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviews.update(id, userId, dto);
  }

  @Delete("reviews/:id")
  remove(
    @Param("id", ParseIdPipe) id: number,
    @ViewerId(ViewerIdPipe) userId: number,
  ) {
    return this.reviews.remove(id, userId);
  }
}
