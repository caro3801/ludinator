<#-- Compléter le profil (first Google login when a field is missing), rewritten from the Keycloak 26.4 base template. -->
<#import "template.ftl" as layout>
<#import "user-profile-commons.ftl" as userProfileCommons>
<@layout.registrationLayout displayMessage=messagesPerField.exists('global'); section>
    <#if section = "header">
        ${msg("loginIdpReviewProfileTitle")}
    <#elseif section = "form">
        <form id="kc-idp-review-profile-form" class="ds-stack" action="${url.loginAction}" method="post" novalidate="novalidate">
            <@userProfileCommons.userProfileFormFields/>
            <div id="kc-form-buttons" class="ds-stack ds-stack--tight">
                <button class="ds-button ds-button--primary ds-button--block" type="submit">${msg("doSubmit")}</button>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
