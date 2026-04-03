import { type AppEvent, type RequestFailure } from "@cvi-python/shared";
export declare class TimelinePanel {
    private panel;
    private readonly collector;
    private readonly failures;
    constructor(maxEvents?: number);
    show(): void;
    recordEvent(event: AppEvent): void;
    recordFailure(failure: RequestFailure): void;
    dispose(): void;
    private postState;
    private getHtml;
    private createNonce;
}
