import { Module } from "@nestjs/common";
import { ParseIdPipe } from "../../common/pipes/parse-id.pipe";
import { ViewerIdPipe } from "../../security/viewer-id.pipe";
import { ReviewsController } from "./reviews.controller";
import { ReviewsService } from "./reviews.service";

@Module({
  controllers: [ReviewsController],
  providers: [ReviewsService, ParseIdPipe, ViewerIdPipe],
})
export class ReviewsModule {}
