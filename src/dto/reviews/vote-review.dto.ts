import { IsEnum } from 'class-validator';
import { ReviewVoteType } from '../../generated/prisma/enums';

export class VoteReviewDto {
	@IsEnum(ReviewVoteType)
	vote_type!: ReviewVoteType;
}
