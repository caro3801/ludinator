<#-- Compléter le profil (required action), rewritten from the Keycloak 26.4 base template. -->
<#import "template.ftl" as layout>
<#import "user-profile-commons.ftl" as userProfileCommons>
<@layout.registrationLayout displayMessage=messagesPerField.exists('global'); section>
    <#if section = "header">
        ${msg("loginProfileTitle")}
    <#elseif section = "form">
        <form id="kc-update-profile-form" class="ds-stack" action="${url.loginAction}" method="post" novalidate="novalidate">
            <@userProfileCommons.userProfileFormFields/>
            <div id="kc-form-buttons" class="ds-stack ds-stack--tight">
                <button class="ds-button ds-button--primary ds-button--block" type="submit">${msg("doSubmit")}</button>
                <#if isAppInitiatedAction??>
                    <button class="ds-button ds-button--secondary ds-button--block" type="submit" name="cancel-aia" value="true" formnovalidate>${msg("doCancel")}</button>
                </#if>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
