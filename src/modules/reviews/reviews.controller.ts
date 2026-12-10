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
import { OptionalViewer, type Viewer } from "../../security/viewer";
import { CreateReviewDto } from "../../dto/reviews/create-review.dto";
import { UpdateReviewDto } from "../../dto/reviews/update-review.dto";
import {
  ReviewFeedQueryDto,
  ReviewListQueryDto,
} from "../../dto/reviews/review-list-query.dto";
import { VoteReviewDto } from "../../dto/reviews/vote-review.dto";
import { ReviewsService } from "./reviews.service";

// Reads are public; when the gateway forwards a viewer, each review also carries
// viewer_vote (LIKE, DISLIKE or null).
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get("reviews")
  feed(
    @Query() query: ReviewFeedQueryDto,
    @OptionalViewer() viewer: Viewer | null,
  ) {
    return this.reviews.feed(query, viewer?.id);
  }

  @Get("reviews/:id")
  findOne(
    @Param("id", ParseIdPipe) id: number,
    @OptionalViewer() viewer: Viewer | null,
  ) {
    return this.reviews.findOne(id, viewer?.id);
  }

  @Get("games/:id/reviews")
  gameReviews(
    @Param("id", ParseIdPipe) id: number,
    @Query() query: ReviewListQueryDto,
    @OptionalViewer() viewer: Viewer | null,
  ) {
    return this.reviews.listForGame(id, query, viewer?.id);
  }

  @Get("users/:id/reviews")
  userReviews(
    @Param("id", ParseIdPipe) id: number,
    @Query() query: ReviewListQueryDto,
    @OptionalViewer() viewer: Viewer | null,
  ) {
    return this.reviews.listForUser(id, query, viewer?.id);
  }

  /** Review count, average rating given and net votes received. */
  @Get("users/:id/stats")
  userStats(@Param("id", ParseIdPipe) id: number) {
    return this.reviews.userStats(id);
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

  /** Sets (or changes) the viewer's vote. Authors cannot vote on their own reviews. */
  @Post("reviews/:id/vote")
  vote(
    @Param("id", ParseIdPipe) id: number,
    @ViewerId(ViewerIdPipe) userId: number,
    @Body() dto: VoteReviewDto,
  ) {
    return this.reviews.vote(id, userId, dto.vote_type);
  }

  /** Removes the viewer's vote. Succeeds even when there was none. */
  @Delete("reviews/:id/vote")
  clearVote(
    @Param("id", ParseIdPipe) id: number,
    @ViewerId(ViewerIdPipe) userId: number,
  ) {
    return this.reviews.clearVote(id, userId);
  }
}
